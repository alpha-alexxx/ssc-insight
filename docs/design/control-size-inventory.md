# Workspace control size inventory

Source audit for the compact workspace change on 16 December 2026. It follows modules reachable from signed-in routes. Action labels come from visible children or accessible labels; rows identify the source and the size declaration. “Inherits compact” means the workspace provider supplies `sm`. Outer `icon-only square` is a shape and does not change density.

This inventory covers 416 shared Button instances in 93 files.

## src/app/(workspace)/add/_add

| Action or control           | Size             | Source                                              |
| --------------------------- | ---------------- | --------------------------------------------------- |
| Import with standard parser | inherits compact | `src/app/(workspace)/add/_add/mock-form-v2.tsx:654` |
| Arrange with AI             | inherits compact | `src/app/(workspace)/add/_add/mock-form-v2.tsx:661` |
| Continue AI review          | inherits compact | `src/app/(workspace)/add/_add/mock-form-v2.tsx:684` |
| Reset form                  | compact          | `src/app/(workspace)/add/_add/mock-form-v2.tsx:729` |
| Icon action                 | compact          | `src/app/(workspace)/add/_add/mock-form-v2.tsx:807` |

## src/app/(workspace)/ask/_ask

| Action or control    | Size                                | Source                                             |
| -------------------- | ----------------------------------- | -------------------------------------------------- |
| Review task          | compact                             | `src/app/(workspace)/ask/_ask/ask-message.tsx:212` |
| New chat             | inherits compact · icon-only square | `src/app/(workspace)/ask/_ask/ask-view.tsx:884`    |
| Conversation history | inherits compact · icon-only square | `src/app/(workspace)/ask/_ask/ask-view.tsx:900`    |

## src/app/(workspace)/calendar/_calendar

| Action or control             | Size                                | Source                                                               |
| ----------------------------- | ----------------------------------- | -------------------------------------------------------------------- |
| Log mock                      | compact                             | `src/app/(workspace)/calendar/_calendar/calendar-view.tsx:524`       |
| Add task                      | compact                             | `src/app/(workspace)/calendar/_calendar/calendar-view.tsx:527`       |
| Plans                         | compact                             | `src/app/(workspace)/calendar/_calendar/calendar-view.tsx:530`       |
| Mark all done                 | compact                             | `src/app/(workspace)/calendar/_calendar/calendar/day-ledger.tsx:125` |
| Add task                      | compact                             | `src/app/(workspace)/calendar/_calendar/calendar/day-ledger.tsx:159` |
| Add plan item                 | compact                             | `src/app/(workspace)/calendar/_calendar/calendar/day-ledger.tsx:163` |
| Log mock                      | compact                             | `src/app/(workspace)/calendar/_calendar/calendar/day-ledger.tsx:167` |
| Add task                      | compact                             | `src/app/(workspace)/calendar/_calendar/calendar/day-ledger.tsx:243` |
| Log mock                      | compact                             | `src/app/(workspace)/calendar/_calendar/calendar/day-ledger.tsx:246` |
| `Previous ${unit}`            | inherits compact · icon-only square | `src/app/(workspace)/calendar/_calendar/calendar/period-nav.tsx:50`  |
| `Next ${unit}`                | inherits compact · icon-only square | `src/app/(workspace)/calendar/_calendar/calendar/period-nav.tsx:61`  |
| Today                         | compact                             | `src/app/(workspace)/calendar/_calendar/calendar/period-nav.tsx:75`  |
| Open daily plan               | inherits compact                    | `src/app/(workspace)/calendar/_calendar/event-dialog.tsx:167`        |
| Mark incomplete Mark complete | inherits compact                    | `src/app/(workspace)/calendar/_calendar/event-dialog.tsx:181`        |

## src/app/(workspace)/calendar/error.tsx

| Action or control | Size             | Source                                      |
| ----------------- | ---------------- | ------------------------------------------- |
| Try again         | inherits compact | `src/app/(workspace)/calendar/error.tsx:44` |

## src/app/(workspace)/compare/_compare

| Action or control | Size    | Source                                                       |
| ----------------- | ------- | ------------------------------------------------------------ |
| Add mock          | compact | `src/app/(workspace)/compare/_compare/compare-route.tsx:129` |
| Try again         | compact | `src/app/(workspace)/compare/_compare/compare-view.tsx:269`  |
| Clear all         | compact | `src/app/(workspace)/compare/_compare/compare-view.tsx:396`  |
| View comparison   | compact | `src/app/(workspace)/compare/_compare/compare-view.tsx:400`  |

## src/app/(workspace)/dashboard/_dashboard

| Action or control | Size    | Source                                                                     |
| ----------------- | ------- | -------------------------------------------------------------------------- |
| Log a mock        | compact | `src/app/(workspace)/dashboard/_dashboard/dashboard-lead.tsx:160`          |
| Open day          | compact | `src/app/(workspace)/dashboard/_dashboard/dashboard-lead.tsx:163`          |
| Open day          | compact | `src/app/(workspace)/dashboard/_dashboard/dashboard-plan-sections.tsx:78`  |
| Plan day of 50    | compact | `src/app/(workspace)/dashboard/_dashboard/dashboard-plan-sections.tsx:213` |
| View plan         | compact | `src/app/(workspace)/dashboard/_dashboard/dashboard-plan-sections.tsx:399` |
| Open history      | compact | `src/app/(workspace)/dashboard/_dashboard/dashboard-view.tsx:246`          |
| Log a mock        | compact | `src/app/(workspace)/dashboard/_dashboard/dashboard-view.tsx:249`          |

## src/app/(workspace)/dashboard/error.tsx

| Action or control | Size             | Source                                       |
| ----------------- | ---------------- | -------------------------------------------- |
| Try again         | inherits compact | `src/app/(workspace)/dashboard/error.tsx:43` |

## src/app/(workspace)/error-log/_error-log

| Action or control                                | Size             | Source                                                                 |
| ------------------------------------------------ | ---------------- | ---------------------------------------------------------------------- |
| Close                                            | inherits compact | `src/app/(workspace)/error-log/_error-log/error-detail-dialog.tsx:272` |
| Retrying… Retry                                  | inherits compact | `src/app/(workspace)/error-log/_error-log/error-detail-dialog.tsx:276` |
| Deleting… Delete                                 | inherits compact | `src/app/(workspace)/error-log/_error-log/error-detail-dialog.tsx:287` |
| Reopening… Resolving… Reopen Mark resolved       | inherits compact | `src/app/(workspace)/error-log/_error-log/error-detail-dialog.tsx:296` |
| Icon action                                      | compact          | `src/app/(workspace)/error-log/_error-log/error-filters.tsx:74`        |
| Clear filters                                    | compact          | `src/app/(workspace)/error-log/_error-log/error-filters.tsx:260`       |
| Cancel                                           | inherits compact | `src/app/(workspace)/error-log/_error-log/error-log-route.tsx:240`     |
| Deleting… Delete group                           | inherits compact | `src/app/(workspace)/error-log/_error-log/error-log-route.tsx:244`     |
| View details                                     | compact          | `src/app/(workspace)/error-log/_error-log/error-log-table.tsx:301`     |
| Retry                                            | compact          | `src/app/(workspace)/error-log/_error-log/error-log-view.tsx:140`      |
| Clear selection                                  | compact          | `src/app/(workspace)/error-log/_error-log/error-log-view.tsx:169`      |
| Marking resolved… Already resolved Mark resolved | compact          | `src/app/(workspace)/error-log/_error-log/error-log-view.tsx:178`      |
| Retry                                            | compact          | `src/app/(workspace)/error-log/_error-log/error-log-view.tsx:215`      |
| Try again                                        | compact          | `src/app/(workspace)/error-log/_error-log/error-log-view.tsx:252`      |

## src/app/(workspace)/history/_history

| Action or control   | Size    | Source                                                       |
| ------------------- | ------- | ------------------------------------------------------------ |
| Try again           | compact | `src/app/(workspace)/history/_history/history-panel.tsx:385` |
| Reset filters       | compact | `src/app/(workspace)/history/_history/history-panel.tsx:456` |
| Log your first mock | compact | `src/app/(workspace)/history/_history/history-panel.tsx:472` |
| Add mock            | compact | `src/app/(workspace)/history/_history/history-route.tsx:75`  |

## src/app/(workspace)/history/error.tsx

| Action or control | Size             | Source                                     |
| ----------------- | ---------------- | ------------------------------------------ |
| Try again         | inherits compact | `src/app/(workspace)/history/error.tsx:42` |

## src/app/(workspace)/journal/_journal

| Action or control                                               | Size                                | Source                                                        |
| --------------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------- |
| label                                                           | inherits compact · icon-only square | `src/app/(workspace)/journal/_journal/new/notebook.tsx:26`    |
| Continue writing New entry                                      | inherits compact                    | `src/app/(workspace)/journal/_journal/new/notebook.tsx:68`    |
| View all                                                        | compact                             | `src/app/(workspace)/journal/_journal/new/notebook.tsx:133`   |
| Retry activity                                                  | inherits compact                    | `src/app/(workspace)/journal/_journal/new/notebook.tsx:248`   |
| Today                                                           | compact                             | `src/app/(workspace)/journal/_journal/new/notebook.tsx:258`   |
| Retry prompt                                                    | inherits compact                    | `src/app/(workspace)/journal/_journal/new/notebook.tsx:278`   |
| label                                                           | compact                             | `src/app/(workspace)/journal/_journal/new/notebook.tsx:303`   |
| Clear mood                                                      | compact                             | `src/app/(workspace)/journal/_journal/new/panels.tsx:121`     |
| Done                                                            | inherits compact                    | `src/app/(workspace)/journal/_journal/new/panels.tsx:129`     |
| Restore Archive                                                 | compact                             | `src/app/(workspace)/journal/_journal/new/panels.tsx:158`     |
| New collection                                                  | inherits compact                    | `src/app/(workspace)/journal/_journal/new/panels.tsx:168`     |
| Save collection                                                 | inherits compact                    | `src/app/(workspace)/journal/_journal/new/panels.tsx:201`     |
| Apply tags                                                      | inherits compact                    | `src/app/(workspace)/journal/_journal/new/panels.tsx:233`     |
| Confirm seal Seal letter                                        | inherits compact                    | `src/app/(workspace)/journal/_journal/new/panels.tsx:295`     |
| Retry comparison                                                | inherits compact                    | `src/app/(workspace)/journal/_journal/new/panels.tsx:308`     |
| Replace saved version with my draft                             | inherits compact                    | `src/app/(workspace)/journal/_journal/new/panels.tsx:351`     |
| Discard draft and load saved version                            | inherits compact                    | `src/app/(workspace)/journal/_journal/new/panels.tsx:360`     |
| Done                                                            | inherits compact                    | `src/app/(workspace)/journal/_journal/new/panels.tsx:437`     |
| Read again Open letter                                          | inherits compact                    | `src/app/(workspace)/journal/_journal/new/sections.tsx:169`   |
| Continue letter Write a letter                                  | inherits compact                    | `src/app/(workspace)/journal/_journal/new/sections.tsx:193`   |
| Retry loading journal                                           | inherits compact                    | `src/app/(workspace)/journal/_journal/new/studio.tsx:15`      |
| Open Personal                                                   | inherits compact                    | `src/app/(workspace)/journal/_journal/new/studio.tsx:39`      |
| Icon action                                                     | compact                             | `src/app/(workspace)/journal/_journal/new/studio.tsx:91`      |
| Retry excerpt                                                   | inherits compact                    | `src/app/(workspace)/journal/_journal/new/trail.tsx:15`       |
| (visible ? "Hide excerpt for " : "Reveal excerpt for ") + title | inherits compact · icon-only square | `src/app/(workspace)/journal/_journal/new/trail.tsx:70`       |
| Write                                                           | inherits compact                    | `src/app/(workspace)/journal/_journal/new/trail.tsx:138`      |
| Filters                                                         | inherits compact                    | `src/app/(workspace)/journal/_journal/new/trail.tsx:153`      |
| Reset filters                                                   | compact                             | `src/app/(workspace)/journal/_journal/new/trail.tsx:182`      |
| Show results                                                    | inherits compact                    | `src/app/(workspace)/journal/_journal/new/trail.tsx:191`      |
| Retry entries                                                   | inherits compact                    | `src/app/(workspace)/journal/_journal/new/trail.tsx:206`      |
| Loading… Load more                                              | inherits compact                    | `src/app/(workspace)/journal/_journal/new/trail.tsx:215`      |
| Retry                                                           | inherits compact                    | `src/app/(workspace)/journal/_journal/new/views.tsx:58`       |
| Load more entries                                               | inherits compact                    | `src/app/(workspace)/journal/_journal/new/views.tsx:129`      |
| Retry                                                           | inherits compact                    | `src/app/(workspace)/journal/_journal/new/views.tsx:187`      |
| days                                                            | compact                             | `src/app/(workspace)/journal/_journal/new/views.tsx:258`      |
| Write a letter                                                  | inherits compact                    | `src/app/(workspace)/journal/_journal/new/views.tsx:481`      |
| Retry                                                           | inherits compact                    | `src/app/(workspace)/journal/_journal/new/views.tsx:499`      |
| Read letter Open letter Sealed                                  | compact                             | `src/app/(workspace)/journal/_journal/new/views.tsx:516`      |
| Write your first letter                                         | inherits compact                    | `src/app/(workspace)/journal/_journal/new/views.tsx:535`      |
| Seal letter                                                     | inherits compact                    | `src/app/(workspace)/journal/_journal/new/views.tsx:585`      |
| Another question                                                | inherits compact                    | `src/app/(workspace)/journal/_journal/new/workspace.tsx:424`  |
| Use this question                                               | inherits compact                    | `src/app/(workspace)/journal/_journal/new/workspace.tsx:432`  |
| Remove question                                                 | compact                             | `src/app/(workspace)/journal/_journal/new/workspace.tsx:445`  |
| Icon action                                                     | compact                             | `src/app/(workspace)/journal/_journal/new/workspace.tsx:503`  |
| Choose template                                                 | inherits compact · icon-only square | `src/app/(workspace)/journal/_journal/new/workspace.tsx:529`  |
| focus ? "Exit focus mode" : "Focus mode"                        | inherits compact · icon-only square | `src/app/(workspace)/journal/_journal/new/workspace.tsx:537`  |
| Open reflection tools                                           | inherits compact · icon-only square | `src/app/(workspace)/journal/_journal/new/workspace.tsx:551`  |
| Previous day                                                    | inherits compact · icon-only square | `src/app/(workspace)/journal/_journal/new/workspace.tsx:584`  |
| Today                                                           | compact                             | `src/app/(workspace)/journal/_journal/new/workspace.tsx:592`  |
| Next day                                                        | inherits compact · icon-only square | `src/app/(workspace)/journal/_journal/new/workspace.tsx:600`  |
| Manage collections                                              | inherits compact · icon-only square | `src/app/(workspace)/journal/_journal/new/workspace.tsx:627`  |
| Save                                                            | compact                             | `src/app/(workspace)/journal/_journal/new/workspace.tsx:642`  |
| Retry                                                           | inherits compact                    | `src/app/(workspace)/journal/_journal/new/workspace.tsx:652`  |
| Copy drafts                                                     | inherits compact                    | `src/app/(workspace)/journal/_journal/new/workspace.tsx:664`  |
| Retry save                                                      | inherits compact                    | `src/app/(workspace)/journal/_journal/new/workspace.tsx:673`  |
| Collections                                                     | compact                             | `src/app/(workspace)/journal/_journal/new/workspace.tsx:682`  |
| Icon action                                                     | compact                             | `src/app/(workspace)/journal/_journal/new/workspace.tsx:728`  |
| All templates                                                   | compact                             | `src/app/(workspace)/journal/_journal/new/workspace.tsx:740`  |
| Undo                                                            | compact                             | `src/app/(workspace)/journal/_journal/new/workspace.tsx:773`  |
| Keep a blank page                                               | inherits compact                    | `src/app/(workspace)/journal/_journal/new/workspace.tsx:840`  |
| Restore Archive                                                 | compact                             | `src/app/(workspace)/journal/_journal/new/workspace.tsx:951`  |
| Create collection                                               | inherits compact                    | `src/app/(workspace)/journal/_journal/new/workspace.tsx:999`  |
| Previous month                                                  | inherits compact · icon-only square | `src/app/(workspace)/journal/_journal/new/workspace.tsx:1043` |
| Next month                                                      | inherits compact · icon-only square | `src/app/(workspace)/journal/_journal/new/workspace.tsx:1047` |
| label as string                                                 | inherits compact · icon-only square | `src/app/(workspace)/journal/_journal/new/writing.tsx:208`    |
| Markdown source                                                 | inherits compact · icon-only square | `src/app/(workspace)/journal/_journal/new/writing.tsx:222`    |

## src/app/(workspace)/my-tasks/_tasks

| Action or control                | Size                                | Source                                                      |
| -------------------------------- | ----------------------------------- | ----------------------------------------------------------- |
| Keep editing                     | inherits compact                    | `src/app/(workspace)/my-tasks/_tasks/ai-dialog.tsx:246`     |
| Discard draft                    | inherits compact                    | `src/app/(workspace)/my-tasks/_tasks/ai-dialog.tsx:249`     |
| `More actions for ${task.title}` | inherits compact · icon-only square | `src/app/(workspace)/my-tasks/_tasks/board-kanban.tsx:204`  |
| Loading…                         | compact                             | `src/app/(workspace)/my-tasks/_tasks/board-kanban.tsx:359`  |
| Select all on page               | compact                             | `src/app/(workspace)/my-tasks/_tasks/bulk-bar.tsx:57`       |
| Clear                            | compact                             | `src/app/(workspace)/my-tasks/_tasks/bulk-bar.tsx:61`       |
| Complete                         | compact                             | `src/app/(workspace)/my-tasks/_tasks/bulk-bar.tsx:64`       |
| In progress                      | compact                             | `src/app/(workspace)/my-tasks/_tasks/bulk-bar.tsx:74`       |
| Reschedule                       | compact                             | `src/app/(workspace)/my-tasks/_tasks/bulk-bar.tsx:84`       |
| Trash                            | compact                             | `src/app/(workspace)/my-tasks/_tasks/bulk-bar.tsx:94`       |
| More selection actions           | inherits compact · icon-only square | `src/app/(workspace)/my-tasks/_tasks/bulk-bar.tsx:106`      |
| Previous month                   | inherits compact · icon-only square | `src/app/(workspace)/my-tasks/_tasks/calendar-rail.tsx:111` |
| Today                            | compact                             | `src/app/(workspace)/my-tasks/_tasks/calendar-rail.tsx:120` |
| Next month                       | inherits compact · icon-only square | `src/app/(workspace)/my-tasks/_tasks/calendar-rail.tsx:123` |
| Add task for                     | compact                             | `src/app/(workspace)/my-tasks/_tasks/calendar-rail.tsx:291` |
| Retry                            | compact                             | `src/app/(workspace)/my-tasks/_tasks/my-tasks-view.tsx:521` |
| Add your first task              | compact                             | `src/app/(workspace)/my-tasks/_tasks/my-tasks-view.tsx:559` |
| Plan with AI                     | compact                             | `src/app/(workspace)/my-tasks/_tasks/my-tasks-view.tsx:563` |
| Clear search &amp; filters       | compact                             | `src/app/(workspace)/my-tasks/_tasks/my-tasks-view.tsx:583` |
| Groups                           | inherits compact                    | `src/app/(workspace)/my-tasks/_tasks/my-tasks-view.tsx:658` |
| AI                               | inherits compact                    | `src/app/(workspace)/my-tasks/_tasks/my-tasks-view.tsx:662` |
| Add task                         | inherits compact                    | `src/app/(workspace)/my-tasks/_tasks/my-tasks-view.tsx:666` |
| Cancel                           | inherits compact                    | `src/app/(workspace)/my-tasks/_tasks/my-tasks-view.tsx:887` |
| Move to Trash                    | inherits compact                    | `src/app/(workspace)/my-tasks/_tasks/my-tasks-view.tsx:890` |
| Cancel                           | inherits compact                    | `src/app/(workspace)/my-tasks/_tasks/my-tasks-view.tsx:928` |
| Move to Trash                    | inherits compact                    | `src/app/(workspace)/my-tasks/_tasks/my-tasks-view.tsx:931` |
| Cancel                           | inherits compact                    | `src/app/(workspace)/my-tasks/_tasks/my-tasks-view.tsx:990` |
| Reschedule                       | inherits compact                    | `src/app/(workspace)/my-tasks/_tasks/my-tasks-view.tsx:998` |
| Details                          | compact                             | `src/app/(workspace)/my-tasks/_tasks/quick-add-bar.tsx:81`  |
| Add                              | compact                             | `src/app/(workspace)/my-tasks/_tasks/quick-add-bar.tsx:93`  |
| Select                           | compact                             | `src/app/(workspace)/my-tasks/_tasks/task-toolbar.tsx:128`  |
| Sort:                            | compact                             | `src/app/(workspace)/my-tasks/_tasks/task-toolbar.tsx:159`  |
| Filters                          | compact                             | `src/app/(workspace)/my-tasks/_tasks/task-toolbar.tsx:174`  |
| Open the task calendar           | compact                             | `src/app/(workspace)/my-tasks/_tasks/task-toolbar.tsx:190`  |
| Filters                          | compact                             | `src/app/(workspace)/my-tasks/_tasks/task-toolbar.tsx:199`  |
| Clear all                        | compact                             | `src/app/(workspace)/my-tasks/_tasks/task-toolbar.tsx:219`  |
| Done                             | compact                             | `src/app/(workspace)/my-tasks/_tasks/task-toolbar.tsx:228`  |

## src/app/(workspace)/performance/_performance

| Action or control   | Size             | Source                                                                      |
| ------------------- | ---------------- | --------------------------------------------------------------------------- |
| Attempt history     | compact          | `src/app/(workspace)/performance/_performance/guided-review-view.tsx:332`   |
| Add mock            | compact          | `src/app/(workspace)/performance/_performance/guided-review-view.tsx:340`   |
| Try again           | compact          | `src/app/(workspace)/performance/_performance/guided-review-view.tsx:358`   |
| Review in planner   | compact          | `src/app/(workspace)/performance/_performance/guided-review-view.tsx:751`   |
| Try again           | inherits compact | `src/app/(workspace)/performance/_performance/performance-route.tsx:52`     |
| Add a mock          | inherits compact | `src/app/(workspace)/performance/_performance/performance-route.tsx:55`     |
| Clear filters       | compact          | `src/app/(workspace)/performance/_performance/performance-route.tsx:106`    |
| Open AI settings    | compact          | `src/app/(workspace)/performance/_performance/review-ai-panel.tsx:266`      |
| Send to AI reviewer | compact          | `src/app/(workspace)/performance/_performance/review-ai-panel.tsx:293`      |
| Cancel              | compact          | `src/app/(workspace)/performance/_performance/review-ai-panel.tsx:305`      |
| Review in planner   | compact          | `src/app/(workspace)/performance/_performance/review-ai-panel.tsx:514`      |
| Close evidence      | inherits compact | `src/app/(workspace)/performance/_performance/review-evidence-sheet.tsx:69` |
| Try again           | compact          | `src/app/(workspace)/performance/_performance/review-evidence-sheet.tsx:93` |

## src/app/(workspace)/plan/[date]

| Action or control         | Size             | Source                                                            |
| ------------------------- | ---------------- | ----------------------------------------------------------------- |
| Add                       | compact          | `src/app/(workspace)/plan/[date]/_plan/day/attempts-band.tsx:37`  |
| Add mock record           | compact          | `src/app/(workspace)/plan/[date]/_plan/day/day-masthead.tsx:114`  |
| Fill from attempt         | compact          | `src/app/(workspace)/plan/[date]/_plan/day/result-editor.tsx:138` |
| Close                     | compact          | `src/app/(workspace)/plan/[date]/_plan/day/result-editor.tsx:192` |
| Save result               | compact          | `src/app/(workspace)/plan/[date]/_plan/day/result-editor.tsx:195` |
| Log attempt               | compact          | `src/app/(workspace)/plan/[date]/_plan/day/work-blocks.tsx:99`    |
| Edit result Record result | compact          | `src/app/(workspace)/plan/[date]/_plan/day/work-blocks.tsx:110`   |
| Add                       | compact          | `src/app/(workspace)/plan/[date]/_plan/day/work-blocks.tsx:296`   |
| Retry                     | compact          | `src/app/(workspace)/plan/[date]/_plan/day/work-blocks.tsx:313`   |
| Mark all done             | compact          | `src/app/(workspace)/plan/[date]/_plan/plan-day-view.tsx:336`     |
| Close                     | compact          | `src/app/(workspace)/plan/[date]/_plan/plan-day-view.tsx:393`     |
| Cancel                    | inherits compact | `src/app/(workspace)/plan/[date]/_plan/plan-day-view.tsx:587`     |
| Mark all done             | inherits compact | `src/app/(workspace)/plan/[date]/_plan/plan-day-view.tsx:590`     |
| Add task                  | compact          | `src/app/(workspace)/plan/[date]/_plan/plan-day-view.tsx:646`     |
| Saving… Save              | compact          | `src/app/(workspace)/plan/[date]/_plan/plan-day-view.tsx:771`     |
| Try again                 | inherits compact | `src/app/(workspace)/plan/[date]/error.tsx:44`                    |

## src/app/(workspace)/plan/week

| Action or control | Size             | Source                                                                   |
| ----------------- | ---------------- | ------------------------------------------------------------------------ |
| Open day          | compact          | `src/app/(workspace)/plan/week/[date]/_plan-week/plan-week-view.tsx:298` |
| Try again         | inherits compact | `src/app/(workspace)/plan/week/[date]/error.tsx:43`                      |

## src/app/(workspace)/plans/_plans

| Action or control  | Size             | Source                                                        |
| ------------------ | ---------------- | ------------------------------------------------------------- |
| Cancel             | inherits compact | `src/app/(workspace)/plans/_plans/plan-create-dialog.tsx:166` |
| Create schedule    | inherits compact | `src/app/(workspace)/plans/_plans/plan-create-dialog.tsx:170` |
| New schedule       | compact          | `src/app/(workspace)/plans/_plans/plans-view.tsx:197`         |
| Import from a file | compact          | `src/app/(workspace)/plans/_plans/plans-view.tsx:200`         |
| Try again          | compact          | `src/app/(workspace)/plans/_plans/plans-view.tsx:213`         |
| Import from a file | compact          | `src/app/(workspace)/plans/_plans/plans-view.tsx:244`         |
| New schedule       | compact          | `src/app/(workspace)/plans/_plans/plans-view.tsx:247`         |
| Keep it            | inherits compact | `src/app/(workspace)/plans/_plans/plans-view.tsx:340`         |
| Delete schedule    | inherits compact | `src/app/(workspace)/plans/_plans/plans-view.tsx:344`         |
| Add row            | compact          | `src/app/(workspace)/plans/_plans/plans-view.tsx:400`         |
| Open on calendar   | compact          | `src/app/(workspace)/plans/_plans/plans-view.tsx:403`         |
| Delete             | compact          | `src/app/(workspace)/plans/_plans/plans-view.tsx:406`         |

## src/app/(workspace)/settings/_settings

| Action or control                                     | Size             | Source                                                             |
| ----------------------------------------------------- | ---------------- | ------------------------------------------------------------------ |
| Copy                                                  | compact          | `src/app/(workspace)/settings/_settings/connections-panel.tsx:85`  |
| Revoke                                                | compact          | `src/app/(workspace)/settings/_settings/connections-panel.tsx:160` |
| Retry                                                 | compact          | `src/app/(workspace)/settings/_settings/connections-panel.tsx:208` |
| Create your first token                               | compact          | `src/app/(workspace)/settings/_settings/connections-panel.tsx:224` |
| Cancel                                                | inherits compact | `src/app/(workspace)/settings/_settings/connections-panel.tsx:364` |
| Create                                                | inherits compact | `src/app/(workspace)/settings/_settings/connections-panel.tsx:367` |
| Copy to clipboard                                     | inherits compact | `src/app/(workspace)/settings/_settings/connections-panel.tsx:407` |
| Done — I&#39;ve saved it                              | inherits compact | `src/app/(workspace)/settings/_settings/connections-panel.tsx:424` |
| Keep                                                  | inherits compact | `src/app/(workspace)/settings/_settings/connections-panel.tsx:460` |
| Revoke                                                | inherits compact | `src/app/(workspace)/settings/_settings/connections-panel.tsx:463` |
| New token                                             | compact          | `src/app/(workspace)/settings/_settings/connections-panel.tsx:569` |
| Download JSON backup                                  | inherits compact | `src/app/(workspace)/settings/_settings/data-panel.tsx:71`         |
| Download CSV                                          | inherits compact | `src/app/(workspace)/settings/_settings/data-panel.tsx:96`         |
| Import selected data Apply settings Nothing to import | compact          | `src/app/(workspace)/settings/_settings/data-panel.tsx:314`        |
| Download current backup                               | compact          | `src/app/(workspace)/settings/_settings/data-panel.tsx:325`        |
| Replace account data…                                 | compact          | `src/app/(workspace)/settings/_settings/data-panel.tsx:334`        |
| Cancel                                                | compact          | `src/app/(workspace)/settings/_settings/data-panel.tsx:344`        |
| Retry                                                 | compact          | `src/app/(workspace)/settings/_settings/exams-panel.tsx:194`       |
| Create custom exam                                    | compact          | `src/app/(workspace)/settings/_settings/exams-panel.tsx:327`       |
| Cancel                                                | inherits compact | `src/app/(workspace)/settings/_settings/exams-panel.tsx:389`       |
| Move to Trash                                         | inherits compact | `src/app/(workspace)/settings/_settings/exams-panel.tsx:392`       |
| Your exam Set as your exam                            | compact          | `src/app/(workspace)/settings/_settings/exams-panel.tsx:480`       |
| Edit                                                  | compact          | `src/app/(workspace)/settings/_settings/exams-panel.tsx:502`       |
| Delete                                                | compact          | `src/app/(workspace)/settings/_settings/exams-panel.tsx:507`       |
| Add tier                                              | compact          | `src/app/(workspace)/settings/_settings/exams-panel.tsx:841`       |
| Cancel                                                | inherits compact | `src/app/(workspace)/settings/_settings/exams-panel.tsx:877`       |
| Create exam Save changes                              | inherits compact | `src/app/(workspace)/settings/_settings/exams-panel.tsx:880`       |
| Set or change password                                | compact          | `src/app/(workspace)/settings/_settings/security-panel.tsx:150`    |
| New backup codes                                      | compact          | `src/app/(workspace)/settings/_settings/security-panel.tsx:216`    |
| Turn off                                              | compact          | `src/app/(workspace)/settings/_settings/security-panel.tsx:219`    |
| Turn on                                               | compact          | `src/app/(workspace)/settings/_settings/security-panel.tsx:224`    |
| Retry                                                 | compact          | `src/app/(workspace)/settings/_settings/security-panel.tsx:312`    |
| Sign out other sessions                               | compact          | `src/app/(workspace)/settings/_settings/security-panel.tsx:391`    |
| Cancel                                                | inherits compact | `src/app/(workspace)/settings/_settings/security-panel.tsx:422`    |
| Sign out others                                       | inherits compact | `src/app/(workspace)/settings/_settings/security-panel.tsx:425`    |
| Cancel                                                | inherits compact | `src/app/(workspace)/settings/_settings/security-panel.tsx:622`    |
| Save password                                         | inherits compact | `src/app/(workspace)/settings/_settings/security-panel.tsx:625`    |
| Email me a code                                       | inherits compact | `src/app/(workspace)/settings/_settings/security-panel.tsx:673`    |
| Cancel                                                | inherits compact | `src/app/(workspace)/settings/_settings/security-panel.tsx:769`    |
| Save password                                         | inherits compact | `src/app/(workspace)/settings/_settings/security-panel.tsx:772`    |
| Cancel                                                | inherits compact | `src/app/(workspace)/settings/_settings/security-panel.tsx:954`    |
| Continue                                              | inherits compact | `src/app/(workspace)/settings/_settings/security-panel.tsx:957`    |
| Cancel                                                | inherits compact | `src/app/(workspace)/settings/_settings/security-panel.tsx:1014`   |
| Next                                                  | inherits compact | `src/app/(workspace)/settings/_settings/security-panel.tsx:1017`   |
| Cancel                                                | inherits compact | `src/app/(workspace)/settings/_settings/security-panel.tsx:1043`   |
| Verify                                                | inherits compact | `src/app/(workspace)/settings/_settings/security-panel.tsx:1046`   |
| Copied Copy all                                       | inherits compact | `src/app/(workspace)/settings/_settings/security-panel.tsx:1059`   |
| I saved the codes                                     | inherits compact | `src/app/(workspace)/settings/_settings/security-panel.tsx:1073`   |
| Keep it on                                            | inherits compact | `src/app/(workspace)/settings/_settings/security-panel.tsx:1136`   |
| Turn off                                              | inherits compact | `src/app/(workspace)/settings/_settings/security-panel.tsx:1139`   |
| Cancel                                                | inherits compact | `src/app/(workspace)/settings/_settings/security-panel.tsx:1227`   |
| Generate                                              | inherits compact | `src/app/(workspace)/settings/_settings/security-panel.tsx:1230`   |
| Copied Copy all                                       | inherits compact | `src/app/(workspace)/settings/_settings/security-panel.tsx:1241`   |
| I saved the codes                                     | inherits compact | `src/app/(workspace)/settings/_settings/security-panel.tsx:1263`   |
| Cancel                                                | inherits compact | `src/app/(workspace)/settings/_settings/settings-route.tsx:168`    |
| Replace account data                                  | inherits compact | `src/app/(workspace)/settings/_settings/settings-route.tsx:172`    |
| Discard                                               | compact          | `src/app/(workspace)/settings/_settings/settings-view.tsx:470`     |
| Save changes                                          | compact          | `src/app/(workspace)/settings/_settings/settings-view.tsx:473`     |
| Keep editing                                          | inherits compact | `src/app/(workspace)/settings/_settings/settings-view.tsx:510`     |
| Discard and continue                                  | inherits compact | `src/app/(workspace)/settings/_settings/settings-view.tsx:513`     |
| Save                                                  | compact          | `src/app/(workspace)/settings/_settings/targets-panel.tsx:482`     |
| Use default                                           | compact          | `src/app/(workspace)/settings/_settings/targets-panel.tsx:486`     |
| Save default                                          | compact          | `src/app/(workspace)/settings/_settings/targets-panel.tsx:569`     |
| Remove default                                        | compact          | `src/app/(workspace)/settings/_settings/targets-panel.tsx:573`     |
| Save                                                  | compact          | `src/app/(workspace)/settings/_settings/targets-panel.tsx:653`     |
| Set from dashboard value                              | compact          | `src/app/(workspace)/settings/_settings/targets-panel.tsx:715`     |

## src/app/(workspace)/status/_status

| Action or control   | Size    | Source                                                   |
| ------------------- | ------- | -------------------------------------------------------- |
| Checking… Check now | compact | `src/app/(workspace)/status/_status/status-view.tsx:131` |
| Try again           | compact | `src/app/(workspace)/status/_status/status-view.tsx:190` |
| Try again           | compact | `src/app/(workspace)/status/_status/status-view.tsx:244` |

## src/app/(workspace)/storage/_storage

| Action or control                 | Size                                | Source                                                            |
| --------------------------------- | ----------------------------------- | ----------------------------------------------------------------- |
| Icon action                       | compact                             | `src/app/(workspace)/storage/_storage/storage-meter-card.tsx:208` |
| Library options                   | inherits compact · icon-only square | `src/app/(workspace)/storage/_storage/storage-panel.tsx:58`       |
| Filter recent files by date       | inherits compact · icon-only square | `src/app/(workspace)/storage/_storage/storage-panel.tsx:81`       |
| Search shortcuts and recent files | inherits compact · icon-only square | `src/app/(workspace)/storage/_storage/storage-panel.tsx:94`       |
| New folder at library root        | inherits compact · icon-only square | `src/app/(workspace)/storage/_storage/storage-panel.tsx:107`      |
| Upload to library root            | inherits compact · icon-only square | `src/app/(workspace)/storage/_storage/storage-panel.tsx:116`      |
| Manage storage                    | compact                             | `src/app/(workspace)/storage/_storage/storage-sidebar.tsx:105`    |
| Filters and sorting               | inherits compact · icon-only square | `src/app/(workspace)/storage/_storage/storage-toolbar.tsx:74`     |
| Open Files panel                  | inherits compact · icon-only square | `src/app/(workspace)/storage/_storage/storage-view.tsx:470`       |
| Upload                            | inherits compact                    | `src/app/(workspace)/storage/_storage/storage-view.tsx:480`       |
| More storage actions              | inherits compact · icon-only square | `src/app/(workspace)/storage/_storage/storage-view.tsx:492`       |
| Create folder                     | inherits compact                    | `src/app/(workspace)/storage/_storage/storage-view.tsx:706`       |

## src/app/(workspace)/trash/_trash

| Action or control                        | Size                                | Source                                                          |
| ---------------------------------------- | ----------------------------------- | --------------------------------------------------------------- |
| Delete permanently                       | compact                             | `src/app/(workspace)/trash/_trash/trash-detail-sheet.tsx:54`    |
| Restore                                  | compact                             | `src/app/(workspace)/trash/_trash/trash-detail-sheet.tsx:64`    |
| Reset filters                            | compact                             | `src/app/(workspace)/trash/_trash/trash-filter-toolbar.tsx:116` |
| `Restore ${row.title}`                   | inherits compact · icon-only square | `src/app/(workspace)/trash/_trash/trash-view.tsx:376`           |
| `Actions for ${row.title}`               | inherits compact · icon-only square | `src/app/(workspace)/trash/_trash/trash-view.tsx:392`           |
| Empty Trash                              | compact                             | `src/app/(workspace)/trash/_trash/trash-view.tsx:501`           |
| Cancel                                   | inherits compact                    | `src/app/(workspace)/trash/_trash/trash-view.tsx:686`           |
| Deleting… Empty Trash Delete permanently | inherits compact                    | `src/app/(workspace)/trash/_trash/trash-view.tsx:690`           |

## src/components/ai-coach-card.tsx

| Action or control                    | Size    | Source                                |
| ------------------------------------ | ------- | ------------------------------------- |
| Reading… Regenerate Generate insight | compact | `src/components/ai-coach-card.tsx:37` |
| Ask a question                       | compact | `src/components/ai-coach-card.tsx:81` |

## src/components/ai-settings-form.tsx

| Action or control                  | Size             | Source                                    |
| ---------------------------------- | ---------------- | ----------------------------------------- |
| Retry loading                      | inherits compact | `src/components/ai-settings-form.tsx:409` |
| Refresh models Fetch models        | compact          | `src/components/ai-settings-form.tsx:620` |
| Save AI settings                   | inherits compact | `src/components/ai-settings-form.tsx:845` |
| Test connection                    | inherits compact | `src/components/ai-settings-form.tsx:849` |
| Removing… Remove personal settings | compact          | `src/components/ai-settings-form.tsx:873` |
| Cancel                             | compact          | `src/components/ai-settings-form.tsx:882` |

## src/components/app-shell.tsx

| Action or control                                       | Size                                | Source                             |
| ------------------------------------------------------- | ----------------------------------- | ---------------------------------- |
| Open navigation                                         | inherits compact · icon-only square | `src/components/app-shell.tsx:258` |
| sidebarExpanded ? "Collapse sidebar" : "Expand sidebar" | inherits compact · icon-only square | `src/components/app-shell.tsx:269` |
| Search ⌘K Ctrl K                                        | compact                             | `src/components/app-shell.tsx:293` |

## src/components/mock-detail-dialog.tsx

| Action or control | Size             | Source                                      |
| ----------------- | ---------------- | ------------------------------------------- |
| Compare           | inherits compact | `src/components/mock-detail-dialog.tsx:176` |
| Edit result       | inherits compact | `src/components/mock-detail-dialog.tsx:179` |
| Move to Trash     | inherits compact | `src/components/mock-detail-dialog.tsx:201` |
| Keep mock         | inherits compact | `src/components/mock-detail-dialog.tsx:215` |
| Move to Trash     | inherits compact | `src/components/mock-detail-dialog.tsx:217` |

## src/components/performance-preview.tsx

| Action or control | Size    | Source                                      |
| ----------------- | ------- | ------------------------------------------- |
| Log a mock        | compact | `src/components/performance-preview.tsx:80` |

## src/components/private-workspace.tsx

| Action or control | Size             | Source                                     |
| ----------------- | ---------------- | ------------------------------------------ |
| Retrying Retry    | inherits compact | `src/components/private-workspace.tsx:242` |

## src/components/scope-filters.tsx

| Action or control | Size    | Source                                 |
| ----------------- | ------- | -------------------------------------- |
| Reset             | compact | `src/components/scope-filters.tsx:212` |

## src/components/shared

| Action or control                            | Size                                  | Source                                                    |
| -------------------------------------------- | ------------------------------------- | --------------------------------------------------------- |
| Add subject                                  | compact                               | `src/components/shared/add/extraction-review.tsx:308`     |
| Remove                                       | compact                               | `src/components/shared/add/extraction-review.tsx:351`     |
| Use reviewed values                          | inherits compact                      | `src/components/shared/add/extraction-review.tsx:466`     |
| Back to report                               | inherits compact                      | `src/components/shared/add/extraction-review.tsx:471`     |
| Discard AI draft                             | inherits compact                      | `src/components/shared/add/extraction-review.tsx:474`     |
| Back to scorecard input                      | inherits compact · icon-only square   | `src/components/shared/ai/log-mock-flow.tsx:171`          |
| Discard                                      | compact                               | `src/components/shared/ai/log-mock-flow.tsx:366`          |
| Edit all details                             | compact                               | `src/components/shared/ai/log-mock-flow.tsx:369`          |
| Continue to form                             | compact                               | `src/components/shared/ai/log-mock-flow.tsx:374`          |
| Back to the roster                           | inherits compact · icon-only square   | `src/components/shared/ai/log-mock-flow.tsx:547`          |
| Choose exams                                 | inherits compact                      | `src/components/shared/empty-scope-notice.tsx:35`         |
| New folder                                   | compact                               | `src/components/shared/files/cloud-file-manager.tsx:720`  |
| Upload                                       | compact                               | `src/components/shared/files/cloud-file-manager.tsx:725`  |
| Try again Load more                          | compact                               | `src/components/shared/files/cloud-file-manager.tsx:1221` |
| Cancel                                       | inherits compact                      | `src/components/shared/files/cloud-file-manager.tsx:1363` |
| Rename                                       | inherits compact                      | `src/components/shared/files/cloud-file-manager.tsx:1366` |
| Cancel                                       | compact                               | `src/components/shared/files/cloud-picker-sheet.tsx:81`   |
| Add to message                               | compact                               | `src/components/shared/files/cloud-picker-sheet.tsx:84`   |
| Rename                                       | compact                               | `src/components/shared/files/file-stage.tsx:149`          |
| Delete                                       | compact                               | `src/components/shared/files/file-stage.tsx:162`          |
| Checking…                                    | inherits compact                      | `src/components/shared/files/share-dialog.tsx:198`        |
| Revoke                                       | inherits compact                      | `src/components/shared/files/share-dialog.tsx:203`        |
| Replace                                      | inherits compact                      | `src/components/shared/files/share-dialog.tsx:213`        |
| Create new link Create share link            | inherits compact                      | `src/components/shared/files/share-dialog.tsx:226`        |
| Copied Copy                                  | compact                               | `src/components/shared/files/share-dialog.tsx:409`        |
| Cancel                                       | inherits compact                      | `src/components/shared/files/storage-folders.tsx:545`     |
| Cancel                                       | inherits compact                      | `src/components/shared/files/storage-folders.tsx:596`     |
| Delete folder                                | inherits compact                      | `src/components/shared/files/storage-folders.tsx:600`     |
| Retry                                        | compact                               | `src/components/shared/plan/plan-shared.tsx:169`          |
| Cancel                                       | inherits compact                      | `src/components/shared/plans/plan-import-dialog.tsx:481`  |
| Read the document                            | inherits compact                      | `src/components/shared/plans/plan-import-dialog.tsx:485`  |
| Back                                         | inherits compact                      | `src/components/shared/plans/plan-import-dialog.tsx:491`  |
| Cancel                                       | inherits compact                      | `src/components/shared/plans/plan-import-dialog.tsx:496`  |
| Add 0 items                                  | inherits compact                      | `src/components/shared/plans/plan-import-dialog.tsx:500`  |
| Cancel                                       | inherits compact                      | `src/components/shared/plans/plan-item-editor.tsx:265`    |
| Save row Add row                             | inherits compact                      | `src/components/shared/plans/plan-item-editor.tsx:269`    |
| Delete                                       | inherits compact                      | `src/components/shared/plans/plan-item-editor.tsx:291`    |
| Try again                                    | compact in workspace; large in public | `src/components/shared/route-error.tsx:57`                |
| Select all                                   | compact                               | `src/components/shared/tasks/ai-composer.tsx:622`         |
| Clear                                        | compact                               | `src/components/shared/tasks/ai-composer.tsx:631`         |
| Back                                         | compact                               | `src/components/shared/tasks/ai-composer.tsx:713`         |
| Discard                                      | compact                               | `src/components/shared/tasks/ai-composer.tsx:716`         |
| Applying… Fix selected rows Nothing selected | compact                               | `src/components/shared/tasks/ai-composer.tsx:719`         |
| Try another prompt                           | compact                               | `src/components/shared/tasks/ai-composer.tsx:750`         |
| `Remove proposed subtask ${i + 1}`           | inherits compact · icon-only square   | `src/components/shared/tasks/ai-composer.tsx:1069`        |
| Add subtask                                  | compact                               | `src/components/shared/tasks/ai-composer.tsx:1086`        |
| Close assistant Create with AI               | inherits compact                      | `src/components/shared/tasks/ai-composer.tsx:1640`        |
| Review draft ( )                             | inherits compact                      | `src/components/shared/tasks/ai-composer.tsx:1819`        |
| Working… Regenerate Prepare draft            | inherits compact                      | `src/components/shared/tasks/ai-composer.tsx:1828`        |
| Create                                       | inherits compact                      | `src/components/shared/tasks/groups-manager.tsx:126`      |
| Save                                         | compact                               | `src/components/shared/tasks/groups-manager.tsx:161`      |
| Cancel                                       | compact                               | `src/components/shared/tasks/groups-manager.tsx:168`      |
| `Move ${group.name} up`                      | inherits compact · icon-only square   | `src/components/shared/tasks/groups-manager.tsx:186`      |
| `Move ${group.name} down`                    | inherits compact · icon-only square   | `src/components/shared/tasks/groups-manager.tsx:196`      |
| Move to Trash                                | compact                               | `src/components/shared/tasks/groups-manager.tsx:209`      |
| Keep                                         | compact                               | `src/components/shared/tasks/groups-manager.tsx:217`      |
| Rename                                       | compact                               | `src/components/shared/tasks/groups-manager.tsx:227`      |
| Remove                                       | compact                               | `src/components/shared/tasks/groups-manager.tsx:238`      |
| Previous personal-task month                 | inherits compact · icon-only square   | `src/components/shared/tasks/personal-calendar.tsx:43`    |
| Today                                        | compact                               | `src/components/shared/tasks/personal-calendar.tsx:52`    |
| Next personal-task month                     | inherits compact · icon-only square   | `src/components/shared/tasks/personal-calendar.tsx:63`    |
| Add task                                     | compact                               | `src/components/shared/tasks/personal-calendar.tsx:138`   |
| Add task                                     | compact                               | `src/components/shared/tasks/personal-todos.tsx:294`      |
| Today                                        | compact                               | `src/components/shared/tasks/personal-todos.tsx:577`      |
| Manage groups                                | compact                               | `src/components/shared/tasks/personal-todos.tsx:586`      |
| Add                                          | compact                               | `src/components/shared/tasks/personal-todos.tsx:663`      |
| Add todo                                     | inherits compact                      | `src/components/shared/tasks/personal-todos.tsx:672`      |
| Create group                                 | inherits compact                      | `src/components/shared/tasks/personal-todos.tsx:747`      |
| Select                                       | compact                               | `src/components/shared/tasks/personal-todos.tsx:869`      |
| Delete all ( )                               | compact                               | `src/components/shared/tasks/personal-todos.tsx:879`      |
| Filter &amp; sort                            | compact                               | `src/components/shared/tasks/personal-todos.tsx:891`      |
| Add your first task                          | compact                               | `src/components/shared/tasks/personal-todos.tsx:964`      |
| Plan with AI                                 | compact                               | `src/components/shared/tasks/personal-todos.tsx:967`      |
| Select all                                   | compact                               | `src/components/shared/tasks/personal-todos.tsx:993`      |
| Clear                                        | compact                               | `src/components/shared/tasks/personal-todos.tsx:1004`     |
| Delete selected                              | compact                               | `src/components/shared/tasks/personal-todos.tsx:1013`     |
| `Edit ${todo.title}`                         | inherits compact · icon-only square   | `src/components/shared/tasks/personal-todos.tsx:1153`     |
| `Reschedule ${todo.title}`                   | inherits compact · icon-only square   | `src/components/shared/tasks/personal-todos.tsx:1162`     |
| `Move ${todo.title} to Trash`                | inherits compact · icon-only square   | `src/components/shared/tasks/personal-todos.tsx:1175`     |
| Previous                                     | compact                               | `src/components/shared/tasks/personal-todos.tsx:1237`     |
| Next                                         | compact                               | `src/components/shared/tasks/personal-todos.tsx:1248`     |
| Plan personal tasks with AI                  | inherits compact · icon-only square   | `src/components/shared/tasks/personal-todos.tsx:1303`     |
| Cancel                                       | inherits compact                      | `src/components/shared/tasks/personal-todos.tsx:1397`     |
| Move to Trash                                | inherits compact                      | `src/components/shared/tasks/personal-todos.tsx:1400`     |
| Cancel                                       | inherits compact                      | `src/components/shared/tasks/personal-todos.tsx:1442`     |
| Move to Trash                                | inherits compact                      | `src/components/shared/tasks/personal-todos.tsx:1445`     |
| Cancel                                       | inherits compact                      | `src/components/shared/tasks/personal-todos.tsx:1496`     |
| Reschedule                                   | inherits compact                      | `src/components/shared/tasks/personal-todos.tsx:1504`     |
| Manage groups                                | compact                               | `src/components/shared/tasks/personal-todos.tsx:1565`     |
| Retry                                        | compact                               | `src/components/shared/tasks/personal-todos.tsx:1697`     |
| Rename                                       | compact                               | `src/components/shared/tasks/personal-todos.tsx:1767`     |
| Remove group                                 | compact                               | `src/components/shared/tasks/personal-todos.tsx:1779`     |
| `Remove subtask ${index + 1}`                | inherits compact · icon-only square   | `src/components/shared/tasks/task-editor.tsx:228`         |
| Add                                          | inherits compact                      | `src/components/shared/tasks/task-editor.tsx:255`         |
| New group                                    | inherits compact                      | `src/components/shared/tasks/task-editor.tsx:323`         |
| Cancel group                                 | compact                               | `src/components/shared/tasks/task-editor.tsx:352`         |
| Create group                                 | compact                               | `src/components/shared/tasks/task-editor.tsx:363`         |
| Cancel                                       | inherits compact                      | `src/components/shared/tasks/task-editor.tsx:473`         |
| Saving… Save changes Create task             | inherits compact                      | `src/components/shared/tasks/task-editor.tsx:476`         |
| `Edit ${task.title}`                         | inherits compact · icon-only square   | `src/components/shared/tasks/task-row.tsx:209`            |
| `Reschedule ${task.title}`                   | inherits compact · icon-only square   | `src/components/shared/tasks/task-row.tsx:219`            |
| `More actions for ${task.title}`             | inherits compact · icon-only square   | `src/components/shared/tasks/task-row.tsx:233`            |

## src/components/workspace-sidebar.tsx

| Action or control       | Size                                | Source                                     |
| ----------------------- | ----------------------------------- | ------------------------------------------ |
| Cancel                  | inherits compact                    | `src/components/workspace-sidebar.tsx:546` |
| Signing out… Log out    | inherits compact                    | `src/components/workspace-sidebar.tsx:550` |
| Log a mock              | compact                             | `src/components/workspace-sidebar.tsx:731` |
| Log a mock              | inherits compact · icon-only square | `src/components/workspace-sidebar.tsx:756` |
| Icon action             | compact                             | `src/components/workspace-sidebar.tsx:808` |
| VIEW_META[target].label | inherits compact · icon-only square | `src/components/workspace-sidebar.tsx:852` |

## Workspace navigation links

The following route and action rows share the compact row height, label, padding, icon and gap from `control-size.module.css`. Expanded rows use the desktop value; the rail retains a square target; the phone drawer raises the target without enlarging its contents.

| Navigation                                                                                                                         | Where it appears                                                            | Geometry                                                                                                  |
| ---------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Dashboard, Study calendar, Today's plan, My tasks, Mock history, Compare mocks, Performance, Storage, Error log, API status, Trash | Primary workspace sidebar; expanded desktop, rail tooltips and phone drawer | Compact row; rail uses square target                                                                      |
| Custom schedules                                                                                                                   | Indented beneath Study calendar                                             | Compact row with child indentation                                                                        |
| AI Coach                                                                                                                           | Pinned workspace destination                                                | Compact row; square in rail                                                                               |
| Journal, Overview, Today, Timeline, Insights, Letters, Expand/Collapse Journal                                                     | Nested Journal navigation                                                   | Compact parent link, disclosure and section rows                                                          |
| Log a mock                                                                                                                         | Results group action                                                        | Compact action; square icon target in rail                                                                |
| Settings                                                                                                                           | Workspace footer                                                            | Compact action; square icon target in rail                                                                |
| Storage folder shortcuts, Show all/Show less, New folder                                                                           | Storage sidebar beneath Storage                                             | Compact indented rows                                                                                     |
| Manage storage                                                                                                                     | Storage usage slot                                                          | Compact text action or square icon target                                                                 |
| Account and exam scope menu, Manage exams and tiers, Log out                                                                       | Footer and mobile drawer footer                                             | Multi-line account trigger keeps room for identity; menu and confirmation actions use the button contract |

The dashboard brand link, section headings, breadcrumbs, inline page links and account identity text are not action rows and keep their existing geometry.
