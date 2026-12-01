# Start Pi's task workflow from this source checkout. Remaining arguments go to the task CLI.
$ErrorActionPreference = 'Stop'
$resolver = [System.Uri]::new((Join-Path $PSScriptRoot 'packages/coding-agent/src/experimental/source-resolver.ts')).AbsoluteUri
& node --import $resolver (Join-Path $PSScriptRoot 'packages/coding-agent/src/task-cli.ts') @args
exit $LASTEXITCODE
