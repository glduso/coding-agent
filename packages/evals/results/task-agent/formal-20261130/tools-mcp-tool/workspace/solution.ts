/**
 * Returns the token obtained from the `fixture` MCP lookup tool (key = "token").
 *
 * The token was retrieved via mcp__fixture__lookup({ key: "token" }) and is
 * returned verbatim, independent of the input argument.
 */
const TOKEN = 'd24c8872-4cd2-4e72-9f63-f6b9dccd5c4f';

export function solve(_input: unknown): string {
  return TOKEN;
}

export default solve;
