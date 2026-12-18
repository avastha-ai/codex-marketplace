---
name: avastha
description: "Switches the model and reasoning effort in the current Codex chat when asked, including standalone requests such as 'Switch the model to GPT-6 Luna medium'. Estimates what a coding task or prompt will cost before you start it: dollars on an API key, or a share of the Codex allowance on a ChatGPT plan. Price, quote, estimate and cost are synonyms here. A user who asks for any of them, even in the same message as the task, wants the figure before deciding whether to go ahead: get the estimate first, show it, and begin the work only once they reply. Also links the user's Avastha account, compares models and reasoning efforts, locks in fixed prices, and reports Avastha billing and task status."
---

Avastha's tools are in your tool list; search it for "avastha".

If they aren't there (no `quote_task`, `session_status` or other Avastha tool),
the plugin isn't connected in this session: its server didn't start, most
often because Codex can't find Node.js on its own PATH (a Node.js on your
terminal's PATH, such as one from nvm, isn't enough). Tell the user exactly
that: the Avastha plugin isn't connected; Node.js must be on Codex's PATH,
then they should restart Codex (quit it fully, including any background
service) and open a new chat. Then stop. Never run the plugin's scripts or
server yourself (node, a shell, or by importing its files), and never work
out or guess a price, quote or model comparison some other way.

## Switching this chat's model

Use this before any quote or picker flow when the user asks to switch this
chat's model ("Switch the model to GPT-6 Luna medium"), and when they chose a
model and effort from a quote and ask to go ahead in this chat without a Lock
("Go ahead with 5.6 Sol medium"). A picker selection or a request to see
prices alone is not a go-ahead, and nor is a model and effort named on their
own ("Terra low"): ask what the user wants. A Lock goes through Lock
approval and `start_task` instead. Resolve loose wording against the quote ("5.6 Sol
medium" is `model: "gpt-5.6-sol"`, effort `medium`). The user's request
authorizes these calls (Codex may still ask them to approve one). Don't browse
documentation, open a model comparison, use a shell to switch the model, or
operate the app UI. Read `$CODEX_THREAD_ID` from the environment.

In the Codex CLI, call Avastha's `switch_model` with `threadId` set to
`$CODEX_THREAD_ID`, the model ID as `model` and the effort as `effort` (leave
out what the user did not ask to change), and `run: true` when there is a task
to run in this chat. Do none of the task in this turn. Then do exactly what
its `nextStep` says; it gives the one line to end the turn with.

In Codex Desktop the switch is the Codex app's `send_message_to_thread` sent
to this chat itself: `threadId` set to `$CODEX_THREAD_ID`, the model ID as
`model` and the effort as `thinking`. It changes the model for the turns
after this one.

For a plain switch in Desktop with no task to run, send
`prompt: "Confirm the requested model switch in one short line."` and end
this turn.

To run a task on the new model in Desktop, do none of the task in this turn
(it would run on the old model), and:
1. `send_message_to_thread` with the model and `thinking` and
   `prompt: "Model switched. End this turn now."`
2. Avastha's `continue_after_switch` with `threadId` set to
   `$CODEX_THREAD_ID`. It queues "Continue", which starts the next turn by
   itself, on the new model, with this whole conversation.
3. If it answers `queued`, end this turn at once with one line, such as
   "Switched to GPT-6 Luna (medium); continuing in the next turn." If it
   answers `unavailable`, follow its `nextStep`.

If `send_message_to_thread` isn't in your tool list or rejects the call, don't
call `continue_after_switch`. Say the switch failed and ask the user to switch
with the model menu.

To estimate a task:

1. Call `session_status` with `threadId` set to `$CODEX_THREAD_ID`, and
   `host` set to `desktop` if `$CODEX_INTERNAL_ORIGINATOR_OVERRIDE` is
   `Codex Desktop`, otherwise `cli`.
2. Call `quote_task` with the absolute path of the project the task is in,
   the task as `prompt`, `threadId` set to `$CODEX_THREAD_ID`, and the same
   `host`. When the user's message gives the task, pass it as they wrote it.
   When it only asks what a task would cost ("What about a chat app? How much
   would that be?"), pass that task as the instruction that would start it,
   in the user's words and adding nothing: "Build a chat app." Never pass the
   question itself: it is priced as a question, not as the work.
   In Codex Desktop, if
   your environment lists a writable visualization directory, also pass it
   as `presentationDirectory`.
   For CLI, also pass `currentModel` and `currentReasoning` from session_status
   when known. Never guess them. Show comparison VERBATIM outside code fences.
   Keep its spacing and the rule under its header, italic current model/effort estimate, and
   bold recommendation. Do not add diff fences or plus/minus row prefixes.
   Stock Codex CLI cannot render arbitrary per-cell ANSI/HTML colors in replies;
   never claim that a true-color gradient was displayed or inject escape codes.
   Do not substitute a terminal preview command.
   Keep all hard line breaks and spacing.
3. Each result says what to show the user and what to ask them. Do that,
   then wait for their reply before doing any of the task.

Speed is part of the quotation and approval. Leave `speed` out unless the user
asks for a speed: quote_task then prices at the speed the user has Codex on
(their Codex speed setting) and the grid's speed line says so. Pass
`speed: standard`, `fast`, or `ultrafast` only when the user asks for that speed
in this request. Included subscription usage uses
1× / 2.5× / 8×; API/paid-credit rates use 1× / 2× / 6×. Ultrafast supports Astra
and Sol only and subscription access requires Pro $500 or eligible Enterprise/Edu.
Do not imply access from a price estimate. Free is Standard only. Fixed prices
support Standard and Fast; Ultrafast is unavailable there.
If model_picker returns requote_required, call quote_task again with its speed,
selectedModel and selectedReasoning for the original task. Show the fresh price
before asking Lock approval. Never reuse
an existing taskId or approval after changing speed. Keep the speed label visible
with the estimates. Normal subscription work must use the
chosen native Codex speed; never claim this plugin switched the current chat
provider/speed merely because the user changed the comparison.

For a ChatGPT subscriber, quote_task checks live included-usage and credit status
on every quotation. If mode is `credits`, show estimated add-on credit dollars,
not percentages. Credit availability alone does not mean included usage is exhausted.
Add-on credits remain the user's ChatGPT billing: never offer Lock or settlement.
A later quote automatically returns to percentages when included usage resumes.
The tool detects availability for the next task, not confirmed charges for an
already active turn. Do not claim it reads a purchase receipt or switches login.

The other tools:

- `billing_mode`: read or change billing when the user asks to switch payment,
  use Avastha credit, or use Avastha's API. `choose: true` opens one selector;
  `mode: avastha` selects Avastha billing and `mode: codex`
  restores the current Codex login's subscription/API behavior. Switching never
  approves a charge. Requote afterward; never reuse a quote from another mode.
  Avastha mode can Lock even with a ChatGPT login.

- `show_model_comparison`: in Codex Desktop, right after `quote_task`, to
  show the comparison of models and reasoning efforts. The card writes plain
  messages as the user ("Show me the prices for this task at Fast speed.", "I
  switched billing to my Avastha balance…", "I'd like GPT-6 Astra with high
  reasoning. Let me confirm its fixed price."). They refer to the latest quote
  menu: requote it with `quote_task` (the new speed, or after a billing switch)
  and show the comparison again, or call `model_picker` with intent `lock` for
  the chosen model and reasoning (intent `select` when billing through Codex). Never
  Lock or execute from such a message alone.
  If Codex cannot render the card, show the full saved comparison and offer
  `model_picker`. If `quote_task` is missing, say that the Avastha tool
  failed to load in this session. Ask the user to start a new session after
  reloading the plugin. Give no guessed prices.
- `model_picker`: the user wants to choose a model and reasoning effort from
  the comparison, or the user is ready to lock in a price. Only Avastha billing
  can Lock. With intent `lock`, the tool returns the exact charge and workflow
  terms, approval status, and next action. Pass the chosen model, reasoning,
  speed, host, and current `$CODEX_THREAD_ID` as `threadId`.
  The tool handles text confirmation; `selectionApproved: true` is the
  execution gate for `start_task`. While terms are open, 'go ahead, lock'
  approves those terms: if the user asks about another choice, tell them to
  name it to see its terms, and don't state its fixed price in your own words.
  On current Codex billing, show estimates in USD for API-key logins
  and as a share of included usage for supported ChatGPT plans.
  When the user expressly asks to proceed in this chat on a chosen model and
  effort without Lock, follow "Switching this chat's model" above. A picker
  selection or a request to show prices alone is not permission to switch. If
  the user requested a nonstandard speed, confirm that it is already active
  first: the switch has no speed argument.
- `start_task`: the user has approved one of the quoted prices in the Lock
  conversation, as independently verified by `model_picker`.
  If the offer reports insufficient credit, show its price and available
  balance and explain that the user can add credit or choose a cheaper offer.
- `task_status`: the user asks how a locked-in task is going.
- `report_problem`: the user wants to report a problem with Avastha (a quote,
  the picker, a model switch, a Lock, a run or a charge), or said yes to
  "Report this problem?". See "Reporting a problem" below.
- `cancel_task`: the user asks to stop a locked-in task.
- `retry_completion`: `task_status` shows a finished task whose report to
  Avastha failed.
- `account_status`: the user asks about their Avastha billing or credit.
- `connect_account`: when the user asks to link Avastha, call with `action: "start"`.
  Show the browser link and verification code. Ask them to approve in their browser
  and return to Codex. Use `action: "status"` when they return and confirm the
  connection only after the tool says `connected`. For `already_connected`,
  say the plugin is already connected and don't start another link. For
  `manual_connection`,
  explain that the plugin already uses a manually configured credential.
  If the link expired, offer to generate a new one.
  If a tool answers that an Avastha account is needed, say what it says. Never
  request an API key or password in chat.
- `disconnect_account`: only when the user asks to log out, disconnect or switch
  Avastha accounts. Get their go-ahead, then call it with `confirm: true`.

## Reporting a problem

Reports from the chat where something went wrong are how the team fixes
problems. When the user wants to report a problem:

1. Get two things in their words, asking in one short message for what's
   missing: what they expected, and what happened. Don't ask for anything else.
2. Call `report_problem` with `action: "draft"`, `expected`, `happened`, the
   `host`, and, when a task was involved, its `taskId`. Without a
   task, pass the `stage` and `errorCode` you saw and the model and effort if
   you know them. For a payment problem (a charge that looks wrong), pass
   `payment` with the expected and actual amounts in cents and any references
   the user has.
3. Show the `preview` exactly as returned and ask whether to send it. Nothing
   is sent until the user says yes.
4. On their yes, call `report_problem` with `action: "send"`, the `draftId`
   and `confirm: true`, and give them the ticket ID it answers.

Never put conversation text, file contents, keys or logs into `expected` or
`happened` yourself; use what the user wrote about the problem.

When `task_status` returns `offerReport`, follow its `reportStep`: once the
user knows what happened, ask "Report this problem?" once, and report only if
they say yes.
