import app from "./app.js";
import { env } from "./config/env.js";

const port = env.port;

app.listen(port, () => {
    console.log(`Sip Saya Catat API running at http://localhost:${port}/api/v1`);
})