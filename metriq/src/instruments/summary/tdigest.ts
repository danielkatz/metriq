export const DEFAULT_COMPRESSION = 100;

/**
 * Merging t-digest quantile estimator (Dunning & Ertl, 2019).
 *
 * Uses the arcsin scale function k_1(q) = (compression / PI) * asin(2q - 1),
 * providing high accuracy near the tails (p01, p99, p999) while keeping memory
 * strictly bounded to O(compression) centroids regardless of observation count.
 *
 * For small datasets (N <= ~0.6 * compression), no observations are merged and
 * quantiles are exact.
 */
export class TDigest {
    public readonly compression: number;
    private readonly maxBufferSize: number;

    private means: number[] = [];
    private weights: number[] = [];
    private buffer: number[] = [];
    private totalWeight: number = 0;
    private min: number = Infinity;
    private max: number = -Infinity;
    private reverseMerge: boolean = false;

    constructor(compression: number = DEFAULT_COMPRESSION) {
        if (typeof compression !== "number" || !Number.isFinite(compression) || compression <= 0) {
            throw new Error("Compression must be a positive finite number");
        }

        this.compression = compression;
        this.maxBufferSize = Math.max(100, Math.ceil(5 * compression));
    }

    public get count(): number {
        return this.totalWeight;
    }

    public get centroidCount(): number {
        return this.means.length;
    }

    public add(value: number): void {
        if (Number.isNaN(value)) {
            return;
        }

        this.buffer.push(value);
        this.totalWeight++;

        if (value < this.min) {
            this.min = value;
        }
        if (value > this.max) {
            this.max = value;
        }

        if (this.buffer.length >= this.maxBufferSize) {
            this.compress();
        }
    }

    public compress(): void {
        const bufLen = this.buffer.length;
        if (bufLen === 0) {
            return;
        }

        const existingLen = this.means.length;

        // Native numeric sort via Float64Array avoids JS comparator callback overhead
        const sortedBuf = Float64Array.from(this.buffer);
        sortedBuf.sort();
        this.buffer.length = 0;

        // Linear merge of existing sorted centroids and newly sorted buffer
        const totalLen = existingLen + bufLen;
        const mergedMeans = new Float64Array(totalLen);
        const mergedWeights = new Float64Array(totalLen);

        let ei = 0;
        let bi = 0;
        let mi = 0;

        while (ei < existingLen && bi < bufLen) {
            if (this.means[ei] <= sortedBuf[bi]) {
                mergedMeans[mi] = this.means[ei];
                mergedWeights[mi] = this.weights[ei];
                ei++;
            } else {
                mergedMeans[mi] = sortedBuf[bi];
                mergedWeights[mi] = 1;
                bi++;
            }
            mi++;
        }

        while (ei < existingLen) {
            mergedMeans[mi] = this.means[ei];
            mergedWeights[mi] = this.weights[ei];
            ei++;
            mi++;
        }

        while (bi < bufLen) {
            mergedMeans[mi] = sortedBuf[bi];
            mergedWeights[mi] = 1;
            bi++;
            mi++;
        }

        // Alternate forward and reverse merge passes to eliminate directional bias
        const reverse = this.reverseMerge;
        this.reverseMerge = !reverse;

        const newMeans: number[] = [];
        const newWeights: number[] = [];
        const n = this.totalWeight;

        let weightSoFar = 0;
        let qLimit = this.q(this.k(0) + 1);

        const startIdx = reverse ? totalLen - 1 : 0;
        let currMean = mergedMeans[startIdx];
        let currWeight = mergedWeights[startIdx];

        for (let step = 1; step < totalLen; step++) {
            const idx = reverse ? totalLen - 1 - step : step;
            const nextMean = mergedMeans[idx];
            const nextWeight = mergedWeights[idx];
            const proposedWeight = currWeight + nextWeight;
            const qNext = (weightSoFar + proposedWeight) / n;

            const canMergeValues = currMean === nextMean || (Number.isFinite(currMean) && Number.isFinite(nextMean));

            if (canMergeValues && qNext <= qLimit) {
                if (currMean !== nextMean) {
                    currMean += ((nextMean - currMean) * nextWeight) / proposedWeight;
                }
                currWeight = proposedWeight;
            } else {
                newMeans.push(currMean);
                newWeights.push(currWeight);
                weightSoFar += currWeight;
                qLimit = this.q(this.k(weightSoFar / n) + 1);
                currMean = nextMean;
                currWeight = nextWeight;
            }
        }

        newMeans.push(currMean);
        newWeights.push(currWeight);

        if (reverse) {
            newMeans.reverse();
            newWeights.reverse();
        }

        this.means = newMeans;
        this.weights = newWeights;
    }

    public quantile(q: number): number {
        if (this.totalWeight === 0) {
            return NaN;
        }

        if (this.buffer.length > 0) {
            this.compress();
        }

        return this.lookupQuantile(q);
    }

    /**
     * Computes multiple quantiles from an ascending-sorted array in a single pass.
     */
    public quantiles(sortedQs: readonly number[]): number[] {
        const len = sortedQs.length;
        const result = new Array<number>(len);

        if (len === 0) {
            return result;
        }

        if (this.totalWeight === 0) {
            result.fill(NaN);
            return result;
        }

        if (this.buffer.length > 0) {
            this.compress();
        }

        const m = this.means.length;
        const n = this.totalWeight;

        if (n === 1 || m === 1) {
            const only = n === 1 ? this.min : this.means[0];
            for (let qi = 0; qi < len; qi++) {
                const q = sortedQs[qi];
                if (q <= 0) {
                    result[qi] = this.min;
                } else if (q >= 1) {
                    result[qi] = this.max;
                } else {
                    result[qi] = only;
                }
            }
            return result;
        }

        const firstHalf = this.weights[0] / 2;
        const lastHalf = this.weights[m - 1] / 2;
        const rightBoundary = n - lastHalf;

        let ci = 0;
        let weightSoFar = firstHalf;

        for (let qi = 0; qi < len; qi++) {
            const q = sortedQs[qi];

            if (q <= 0) {
                result[qi] = this.min;
                continue;
            }
            if (q >= 1) {
                result[qi] = this.max;
                continue;
            }

            const index = q * n;

            if (index < firstHalf) {
                result[qi] =
                    this.weights[0] === 1 ? this.min : this.interpolate(this.min, this.means[0], index / firstHalf);
                continue;
            }

            if (index >= rightBoundary) {
                result[qi] =
                    this.weights[m - 1] === 1
                        ? this.max
                        : this.interpolate(this.means[m - 1], this.max, (index - rightBoundary) / lastHalf);
                continue;
            }

            while (ci < m - 1) {
                const dw = (this.weights[ci] + this.weights[ci + 1]) / 2;
                if (weightSoFar + dw > index) {
                    result[qi] = this.interpolate(this.means[ci], this.means[ci + 1], (index - weightSoFar) / dw);
                    break;
                }
                weightSoFar += dw;
                ci++;
            }

            if (ci >= m - 1) {
                result[qi] = this.max;
            }
        }

        return result;
    }

    public reset(): void {
        this.means = [];
        this.weights = [];
        this.buffer = [];
        this.totalWeight = 0;
        this.min = Infinity;
        this.max = -Infinity;
        this.reverseMerge = false;
    }

    private lookupQuantile(q: number): number {
        const n = this.totalWeight;
        if (n === 1) {
            return this.min;
        }
        if (q <= 0) {
            return this.min;
        }
        if (q >= 1) {
            return this.max;
        }

        const m = this.means.length;
        if (m === 1) {
            return this.means[0];
        }

        const index = q * n;
        const firstHalf = this.weights[0] / 2;

        if (index < firstHalf) {
            return this.weights[0] === 1 ? this.min : this.interpolate(this.min, this.means[0], index / firstHalf);
        }

        const lastHalf = this.weights[m - 1] / 2;
        const rightBoundary = n - lastHalf;

        if (index >= rightBoundary) {
            return this.weights[m - 1] === 1
                ? this.max
                : this.interpolate(this.means[m - 1], this.max, (index - rightBoundary) / lastHalf);
        }

        let weightSoFar = firstHalf;
        for (let i = 0; i < m - 1; i++) {
            const dw = (this.weights[i] + this.weights[i + 1]) / 2;
            if (weightSoFar + dw > index) {
                return this.interpolate(this.means[i], this.means[i + 1], (index - weightSoFar) / dw);
            }
            weightSoFar += dw;
        }

        return this.max;
    }

    private interpolate(left: number, right: number, fraction: number): number {
        if (left === right) {
            return left;
        }
        if (!Number.isFinite(left) || !Number.isFinite(right)) {
            return fraction < 0.5 ? left : right;
        }
        return left + fraction * (right - left);
    }

    private k(q: number): number {
        const clamped = Math.max(-1, Math.min(1, 2 * q - 1));
        return (this.compression / Math.PI) * Math.asin(clamped);
    }

    private q(k: number): number {
        const half = this.compression / 2;
        if (k <= -half) {
            return 0;
        }
        if (k >= half) {
            return 1;
        }
        return (Math.sin((k * Math.PI) / this.compression) + 1) / 2;
    }
}
