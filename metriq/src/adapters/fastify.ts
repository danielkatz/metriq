import type { FastifyRequest, FastifyReply, RouteHandlerMethod } from "fastify";
import type { Metrics } from "../metrics";
import { scrapeHandler } from "../node";

export const prometheus = (metrics: Metrics): RouteHandlerMethod => {
    const handler = scrapeHandler(metrics);
    return (req: FastifyRequest, reply: FastifyReply) => {
        const { contentType, stream } = handler.scrape(req.headers.accept);
        return reply.type(contentType).send(stream);
    };
};
