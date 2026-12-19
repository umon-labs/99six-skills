---
name: structured-logging
description: "Structured logging standard for every IO and error boundary — database writes, external API calls, filesystem operations, exception handlers. Use when writing or reviewing code that persists data, calls a third-party service, touches the filesystem, or catches an exception. The bar: if this fails on a cloud host at 03:00 and the log stream is the only artifact, can the failure be diagnosed?"
---

# Structured logging at every IO and error boundary

Operational truth must be visible from production/cloud logs. **Assume local
debugging access does not exist.**

## The completeness standard

Before calling any IO-touching change done, ask:

> If this fails on Railway/cloud at 03:00 and the only artifact available is
> the log stream, can the failure be diagnosed?

If not, logging is incomplete. That question is the whole skill; the sections
below are what it usually implies.

## Database writes

Every meaningful database write MUST log:

- operation
- table/entity
- key identifying fields
- resulting id or affected-row count
- outcome
- error context if failed

```text
operation=create
table=invoice
client_id=123
object_id=456
result_id=981
outcome=success
```

Do not log secrets or unnecessary sensitive payloads.

## External API calls

Log:

- service
- endpoint/operation
- status code
- latency
- relevant request identifier
- retry state where applicable
- non-2xx error body or normalized error details

Never leak secrets, tokens, or credentials.

## Filesystem operations

Log meaningful reads, writes, moves, deletes, and generated outputs. Include as
applicable: path, size, mtime, operation result.

## Exception handlers

NEVER:

```python
except:
    pass
```

NEVER use this for production diagnostics:

```python
except Exception as e:
    print(e)
```

Use structured logging. For Python, `logger.exception(...)`.

Include the context needed to understand:

- what operation failed
- which input/object failed
- why the exception is being swallowed, if it is intentionally not propagated

**An intentional catch MUST document why continuation is safe.**

## Python specifics

Use the `logging` module for operational logs. `print()` may coexist for
human-oriented CLI output, but `print()` is not production observability.
