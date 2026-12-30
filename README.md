# Alumnx Compass

A local career assistant prototype for the Alumnx AI FDE Talent Hunt.

## Run in VS Code

This workspace already has a Python virtual environment and Node dependencies. Press **Ctrl+Shift+B** to launch both services when they are stopped. Open http://127.0.0.1:3010. Stop both tasks before restarting. The API listens on 127.0.0.1 port 8010.

For a fresh Windows checkout, use Node 24 and Python 3.14 in the project folder.

```powershell
npm.cmd ci
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Start the two VS Code tasks or use separate terminals to run `npm.cmd run dev` and `.venv/Scripts/python -m uvicorn server:app --port 8010`.

## Try it

1. Choose Explore programs. Ask "What is the Accelerator schedule?" then "Fees?"
2. Rate an answer and refresh. Open Analytics to review question types and ratings.
3. Attach your own or a fictional text-based PDF or DOCX under 4 MB. The server reads up to eight PDF pages or the Word paragraphs and tables. The skills check uses a fixed vocabulary. The file stays in memory during parsing. Chat messages, detected skills and ratings remain in this browser until you delete the chat or clear site data.

## Optional services

Edit the ignored .env locally and restart the API. Never paste credentials into chat, a recording or Git. Leave fields empty for local-only testing.

- GEMINI_API_KEY and GEMINI_MODEL enable generated answers from retrieved excerpts. Use a model ID without a models/ prefix. This sends the question, previous question and selected excerpts to Gemini. Enter numeric INPUT_USD_PER_MILLION and OUTPUT_USD_PER_MILLION rates for that model to estimate generation costs. The local setup uses gemini-3.5-flash-lite at standard list rates of $0.30 input and $2.50 output per million tokens. Estimates exclude credits and free allowances.
- ALUMNX_MCP_URL enables read-only portal searches. Keyword searches send search terms. Choosing the search button after a resume scan sends a skills list. No posting tools are called. Structured listings are sorted by matching terms. Both search tools were verified with the portal using synthetic skills. The UI shows up to six results.

## Code and checks

- app/page.tsx and app/style.css implement chat, history, feedback and local analytics.
- server.py defines the FastAPI routes. knowledge.py uses section offsets in overview.txt, extracted from the provided overview. Update offsets when replacing the source.
- ranking.py handles portal responses and deduplication.
- Run `.venv/Scripts/python -m unittest -v` and `npm.cmd run check` for offline checks.

This build is for local development. Before public deployment, add authentication, user-scoped storage, upload isolation, rate limits and staff-only analytics. Remaining product work includes semantic retrieval, broader conversation context, structured experience and education extraction, weighted matching, course recommendations and separate AI sentiment estimates.


## Job explorer

Open Jobs from the chat header or submit a portal search. Use the top search box for a fresh search and the second box to filter existing results. On small screens, close the full-screen explorer to return to chat. Choose two or three listings to compare. Bookmarks and profile edits stay in this browser for the current chat.

Match scores use listed skill coverage (60), target title term coverage (15), experience range (10), location (10) and work mode (5). Only fields supplied by both sides count toward the denominator. Scores with few factors have limited evidence. Unscored means no comparable fields. These are transparent heuristics, not hiring probabilities. Use How this matches to check each result. A profile search sends the skills list to the portal. Local edits and filters do not trigger requests.

Run node --test match.test.mjs using Node 24 to check parsing and scoring.

## Chat commands and voice messages

Start with “Find Python jobs” or upload a sample resume and choose the skills search. Follow-ups run locally on the current result set, with the same filters and ranking used in the explorer. For example, try “Show only fresher roles in Hyderabad”, “Only remote”, “Compare my top three”, “Compare jobs 1 and 2”, “Explain job 1”, “Save job 2”, “Show saved jobs” and “Clear filters”. A new “Find” search queries the portal. Numbered references follow the current display order. Entry level includes fresher listings and ranges starting at zero. A missing field will not pass a filter for that field.

Use the microphone with an empty message box on localhost or HTTPS. Tap to start, or hold and release for a preview. Slide left while holding to cancel. Pause and resume or stop to listen, then send or discard. The limit is 60 seconds. Sending transfers a mono WAV to the local API and on to Gemini for transcription. The transcript follows the same routing as typed messages. The browser keeps sent audio in IndexedDB and the transcript in local chat history. Deleting the conversation removes its audio. Transcription counts toward token and cost estimates. Use a private browser profile for personal material.

Run node --test commands.test.mjs match.test.mjs and .venv/Scripts/python -m unittest -v for offline checks. The local intent parser covers common job commands in English. It does not support arbitrary natural language or infer missing fields.
