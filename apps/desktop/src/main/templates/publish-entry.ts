// The publish script of the public templates repository: see publish-main.ts.
import { publishMain } from "./publish-main";

process.exit(await publishMain(process.argv.slice(2)));
