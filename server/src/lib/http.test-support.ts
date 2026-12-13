import { once } from "node:events";
import { createServer, type RequestListener } from "node:http";
import { beforeAll } from "vitest";

export function useTestServer(app: RequestListener) {
	const server = createServer(app);
	beforeAll(async () => {
		server.listen(0, "127.0.0.1");
		await once(server, "listening");
		return () =>
			new Promise<void>((resolve, reject) => {
				server.close((error) => (error ? reject(error) : resolve()));
			});
	});
	return server;
}
