/** Validate the frozen dataset only. Actual coding-agent evaluation is intentionally a separate future step. */
import { validateSwebenchDataset } from "./dataset.ts";

if (process.argv.length !== 2) throw new Error("This command accepts no options and only validates the dataset");
console.log(JSON.stringify(validateSwebenchDataset(), null, 2));
