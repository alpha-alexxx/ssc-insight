export const FAQ_GROUPS = [
  {
    title: "Getting started",
    items: [
      {
        question: "Is the landing demo connected to my account?",
        answer:
          "No. The demo uses labelled synthetic results and an example study day. Filters and task changes stay in memory until you reset or reload. It does not fetch account records or save anything to your workspace.",
      },
      {
        question: "Does it handle sectional and subject mocks?",
        answer:
          "Yes. Full mocks, subject tests and supported sectionals keep their own paper pattern. Built-in exams include CGL, CHSL, MTS, CPO, GD Constable, Stenographer and Selection Post; custom exams are supported too. For the CGL Tier 2 sample, Computer Knowledge is qualifying and scored separately from the 390 merit marks.",
      },
      {
        question: "Do I need a Google account?",
        answer:
          "No. You can sign in with Google, or create an email account with a password — and any account can sign in with a 6-digit code emailed to it instead of a password. Whichever way in, the workspace stays private: no guest mode, no shared account, no administrator view.",
      },
    ],
  },
  {
    title: "Scoring and tracking",
    items: [
      {
        question: "How is the score calculated?",
        answer:
          "Scores use the marking pattern saved with your attempt, so later exam updates do not rewrite your history. The CGL Tier 2 sample uses +3 for correct, −1 for incorrect and zero for skipped answers, across 390 merit marks. Score percentage, accuracy and a platform-reported percentile remain different measurements.",
      },
      {
        question: "How do targets, accuracy and percentile differ?",
        answer:
          "A marks target is a goal for a comparable paper. Score percentage divides marks earned by the maximum. Accuracy measures correct answers among questions attempted. A percentile describes your standing among other test takers and comes from the test platform.",
      },
      {
        question: "What if I attempt a mock on a different day than scheduled?",
        answer:
          "The attempt date is what the tracker records, and history, filters and every chart use it. Logging an attempt never moves or completes a plan task, so the schedule stays exactly where it was.",
      },
    ],
  },
  {
    title: "Privacy and account access",
    items: [
      {
        question: "Do I have to configure the AI?",
        answer:
          "No. Mock tracking, charts and planning work without AI. Configure an available provider in Settings if you want help reviewing permitted study context. Suggestions and drafts still need your review before changes are saved. Personal keys are encrypted and excluded from backups.",
      },
      {
        question: "How private is my journal?",
        answer:
          "Journal content is encrypted using server-held keys; the application can decrypt it after sign-in. It is kept out of MCP tools, search and the study coach. Journal backup content requires a separate opt-in; ordinary exported entries are readable, while letter envelopes stay encrypted.",
      },
      {
        question: "What if I forget my password?",
        answer:
          "Request a code on the reset page and set a new password against it — the same code path also sets a first password on a Google-only account. Your data is untouched by a reset: attempts, plan progress and targets stay exactly where they were.",
      },
    ],
  },
  {
    title: "Backups and portability",
    items: [
      {
        question: "Can I move my data to another account?",
        answer:
          "Export a JSON backup, sign in with the other account, and import it. The file carries no email, user ID or credentials. Merge keeps what is already there and skips exact duplicates; replace asks for a fresh safety backup and a confirmation naming the account before it deletes anything.",
      },
      {
        question: "What stays out of a backup?",
        answer:
          "Cloud files, AI credentials and usage, and conversations stored on this device are excluded. Journal content needs a separate opt-in. Keep a private copy of your backup file.",
      },
    ],
  },
];
export const FAQ_ITEMS = FAQ_GROUPS.flatMap((group) => group.items);
