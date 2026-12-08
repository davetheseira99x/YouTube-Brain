# YouTube Brain v0.3.0

A local-first Chrome extension that turns public YouTube videos into structured knowledge using the Gemini API.

## v0.3.0 additions

- **Watch Later Inbox**: syncs your signed-in YouTube Watch Later playlist directly from the YouTube webpage.
- **Oldest-first import**: the scraper attempts to switch Watch Later to `Date added (oldest)` before collecting videos.
- **Deduplication by YouTube video ID**: the same video is never added twice.
- **Extension-aware pending state**: a video is pending only if YouTube Brain has not analyzed it. YouTube watch history is not used.
- **Batch analysis queue**: analyze the next 1, 5, 10, 25, or all pending items sequentially.
- **Pause / retry / failure states**: API errors are stored per video and rate-limit errors pause the batch.
- **Never silently lose imported items**: if a previously imported pending video later disappears from Watch Later, it remains in the extension queue until analyzed or manually removed.
- **Unlimited Chrome local storage permission** to avoid the normal small storage quota as the library grows.

## Why Watch Later is imported from the webpage

YouTube's official Data API explicitly blocks retrieving items from the special Watch Later playlist. YouTube Brain therefore opens your Watch Later page in a background tab while you are signed in, reads the playlist items visible to your own browser, lazy-loads the list, and closes the temporary tab afterward.

This does **not** use your YouTube watch history and does not require a separate YouTube API key or OAuth setup.

Because the importer depends on YouTube's webpage structure, a future YouTube UI redesign may require an extension update. The queue reports whether the oldest-first sort could be verified and whether the lazy-load pass completed.

## Install

1. Unzip the folder.
2. Open `chrome://extensions`.
3. Enable **Developer mode**.
4. Click **Load unpacked** and choose the `youtube-brain-extension-v0.3.0` folder.
5. Open **Settings** and save your Gemini API key.
6. Open YouTube Brain and click **Sync Watch Later** or open **Watch Later Queue**.

## Batch note

Gemini's free tier currently limits YouTube URL input to a total of 8 hours of YouTube video per day. Paid tier limits differ. Batch analysis in this extension is sequential and automatically pauses when a quota/rate-limit error is returned.

## v0.3.1
- Saves the actual YouTube video name for single-video analyses by reading YouTube's page metadata instead of the browser tab title.
- Automatically strips the trailing `- YouTube` suffix from older saved items.
- Displays full titles everywhere (Library, detail view, Watch Later queue, side panel) with smaller typography instead of ellipsis/read-more style truncation.
