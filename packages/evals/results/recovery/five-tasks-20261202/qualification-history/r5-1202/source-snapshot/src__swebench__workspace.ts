/** Prepare an isolated baseline using the official image; shared by coding and recovery evaluations. */
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { SwebenchTask } from "./dataset.ts";

/** Export the specified base commit and native dependencies before starting the model. */
export function prepareSwebenchWorkspace(
	task: SwebenchTask,
	image: string,
	root: string,
	seed: string,
	container: string,
) {
	const workspace = join(root, "workspace"),
		gitDir = join(root, "baseline.git");
	function command(executable: string, args: string[], cwd = root, timeout = 1200000): Buffer {
		const result = spawnSync(executable, args, { cwd, timeout, maxBuffer: 512 * 1024 * 1024, windowsHide: true });
		if (result.status !== 0)
			throw new Error(`${executable} failed: ${result.error?.message ?? result.stderr?.toString().slice(-4000)}`);
		return result.stdout;
	}
	const cached = spawnSync("docker", ["image", "inspect", image], { windowsHide: true });
	if (cached.status !== 0) {
		const pull = spawnSync("docker", ["pull", image], { encoding: "utf8", timeout: 1200000, windowsHide: true });
		writeFileSync(join(root, "image-pull.log"), (pull.stdout ?? "") + (pull.stderr ?? ""));
		if (pull.status !== 0) throw new Error(`Official image pull failed: ${pull.error?.message ?? pull.stderr}`);
	} else
		writeFileSync(
			join(root, "image-pull.log"),
			"Using local official image; exact image identity is recorded in image.json\n",
		);
	writeFileSync(join(root, "image.json"), command("docker", ["image", "inspect", image]));
	command("docker", ["run", "-d", "--network", "none", "--name", seed, image, "tail", "-f", "/dev/null"]);
	const archive = join(root, "baseline.tar");
	writeFileSync(
		archive,
		command("docker", ["exec", "-w", "/testbed", seed, "git", "archive", "--format=tar", task.base_commit]),
	);
	const extractor = fileURLToPath(new URL("../../scripts/extract-swebench.py", import.meta.url));
	command("python", [extractor, archive, workspace]);
	if (["scikit-learn/scikit-learn", "astropy/astropy", "matplotlib/matplotlib"].includes(task.repo)) {
		// Compiled extensions are runtime dependencies, not model patches. Preserve them before indexing.
		command("docker", [
			"exec",
			seed,
			"bash",
			"-c",
			"cd /testbed && git ls-files --others --ignored --exclude-standard -z | tar --null -T - -cf /tmp/native.tar",
		]);
		const nativeArchive = join(root, "native-extensions.tar");
		command("docker", ["cp", `${seed}:/tmp/native.tar`, nativeArchive]);
		command("python", [extractor, nativeArchive, workspace]);
	}
	command("git", ["init", "--bare", gitDir]);
	const gitArgs = [
		"-c",
		"core.autocrlf=false",
		"-c",
		"core.filemode=false",
		`--git-dir=${gitDir}`,
		`--work-tree=${workspace}`,
	];
	command("git", [...gitArgs, "add", "--force", "."], workspace);
	command("docker", [
		"run",
		"-d",
		"--network",
		"none",
		"--env",
		"PYTHONPATH=/testbed",
		"--mount",
		`type=bind,source=${workspace},target=/testbed`,
		"--name",
		container,
		image,
		"tail",
		"-f",
		"/dev/null",
	]);

	return gitArgs;
}
