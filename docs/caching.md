
## Journal

Journal day and summary query keys live under `journal`. Responses are `private, no-store`; client queries use `staleTime: 0`, `gcTime: 0`, no persistent storage and no automatic error retries. All journal mutations invalidate the family; shared Trash actions invalidate it too. The editor keeps its own versioned in-memory draft so refetches cannot overwrite typing. No server shared cache contains decrypted journal data. Capsule plaintext is fetched only on explicit Open after the server checks its release date.
