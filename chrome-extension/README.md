# Zenith YouTube Collector (Chrome Extension)

## Install (Load Unpacked)
1. Open Chrome and go to `chrome://extensions`.
2. Enable "Developer mode" (top right).
3. Click "Load unpacked" and choose the `chrome-extension` folder in this repo.
4. Open any `https://www.youtube.com/*` page.

## How It Works
- Hover a video title to reveal the "+" collect button (shorts and regular videos).
- A fixed panel appears at the bottom-right showing count and topic.
- Topic defaults to the current search query when available; you can override it.
- Click "Submit" to export JSON (clipboard first, fallback to download).

## Payload Shape
```json
{
  "topic": "...",
  "searchQuery": "...",
  "collectedAt": "ISO timestamp",
  "items": [
    {
      "id": "...",
      "url": "...",
      "type": "video|short",
      "title": "...",
      "channel": "...",
      "topic": "...",
      "searchQuery": "...",
      "analytics": {
        "vidiqVph": "...",
        "vidiqOutlier": "...",
        "vidiqViewsText": "...",
        "vidiqEngagementRate": "..."
      },
      "collectedAt": "ISO timestamp",
      "source": "youtube"
    }
  ],
  "source": "youtube"
}
```

## Sync Hook (Future)
On submit, the content script also emits a page message:
`window.postMessage({ type: 'ZENITH_COLLECTION_SUBMIT', payload }, window.location.origin)`

This can be used by the local app at `http://localhost:3010` to sync without re-collecting.
