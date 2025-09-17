import { tool } from "ai";
import { simpleGit } from "simple-git";
import { string, z, type output } from "zod";
import { file } from "bun";
import { write } from "bun";

const excludeFiles = ["dist", "bun.lock"];

const fileChange = z.object({
  rootDir: z.string().min(1).describe("The root directory"),
});

type FileChange = z.infer<typeof fileChange>;

// Function to get the code changes made in a given directory using git
async function getFileChangesInDirectory({ rootDir }: FileChange) {
  const git = simpleGit(rootDir);
  const summary = await git.diffSummary();
  const diffs: { file: string; diff: string }[] = [];

  // Get diffs for each changed file, excluding specified files
  for (const file of summary.files) {
    if (excludeFiles.includes(file.file)) continue;
    const diff = await git.diff(["--", file.file]);
    diffs.push({ file: file.file, diff });
  }

  return diffs;
}

// Tool to get the code changes made in a given directory
export const getFileChangesInDirectoryTool = tool({
  description: "Gets the code changes made in given directory",
  inputSchema: fileChange,
  execute: getFileChangesInDirectory,
});



/**  Track the file changes and 
 * generate a commit message tool */
const generateCommitMessageInput = z.object({
  diffs: z.array(z.object({
    file: z.string().min(1).describe("The file name"),
    diff: z.string().min(1).describe("The git diff of the file"),
  })).describe("Array of file diffs"),
});

async function generateCommitMessage({ diffs }: z.infer<typeof generateCommitMessageInput>) {
  if (!diffs.length) {
    return "chore: no changes detected";
  }

  // Simple heuristic: summarize file changes
  const changedFiles = diffs.map(d => d.file);
  const summary = changedFiles.length === 1
    ? `Update ${changedFiles[0]}`
    : `Update ${changedFiles.length} files: ${changedFiles.join(", ")}`;

  // Optionally, you could analyze the diffs for more detail
  return `chore: ${summary}`;
}

/**
 * A function that generate commit message 
 * based pon the file changes: diffs
 */
export const generateCommitMessageTool = tool({
  description: "Generates a commit message based on file changes",
  inputSchema: generateCommitMessageInput,
  execute: generateCommitMessage,
});



/**
 * Write the code review to a markdown file tool
 */
export const writeCodeReviewInput = z.object({
  diffs: z.array(z.object({
    file: z.string().min(1),
    diff: z.string().min(1),
    recommendation: z.string().optional(), 

  })),

  outputPath: z.string().default("code_review.md"),
});

type WriteCodeReviewInput = z.infer<typeof writeCodeReviewInput>;

// Write code review to markdown file
export const writeCodeReviewToMarkdownFile = async ({
  diffs,
  outputPath = "code-review.md",
}: WriteCodeReviewInput): Promise<string> => {
  if (!diffs.length) {
    throw new Error("No diffs provided for code review");
  }
  const lines: string[] = [
    "# Code review",
    "",
    `Generated on ${new Date().toISOString()}`,
    "",
  ];

  for (const { file, diff, recommendation } of diffs) {
    lines.push(`## ${file}`);
    lines.push("");
    lines.push("```diff");
    lines.push(diff.trim());
    lines.push("```");

    if (recommendation) {
      lines.push("");
      lines.push(`**Recommendation:** ${recommendation}`);
    }
    lines.push("");
  }
  const markdowncontent = lines.join("\n");
  await write(outputPath, markdowncontent);
  return outputPath;

};