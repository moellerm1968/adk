import { createServer } from "node:http";
import { createApp } from "./app.js";

const port = Number(process.env.PORT ?? 3000);

const { app } = await createApp(process.env.SCRUMFLOW_WORKSPACE_ROOT);

createServer(app).listen(port, () => {
  console.log(`ScrumFlow backend listening on http://localhost:${port}`);
});
