# Voice and dictation

Voice starts muted. Chat, decisions and project updates work without a microphone, a Google account or an API key. Use the sound button to choose a mode for the current project. Tap it again to mute and stop any recording or playback. Reloading, switching projects or changing the interface language restores mute.

| Mode | What happens | What reaches Google |
| --- | --- | --- |
| Device voices | The browser reads new team messages using installed local voices. Availability and voice variety depend on the device and language. | Nothing through the board's voice integration. |
| Gemini dictation only | Hold the microphone to dictate. Release it to send the transcript as chat or fill the open decision answer. | The audio sent during the hold, plus the session settings. |
| Gemini dictation and team voices | Adds readouts of newly saved messages in each active member's assigned voice. | The same dictation data and each eligible message sent for reading. |

A decision answer still needs explicit submission. Check the text before submitting. Spoken input can be misheard. Messages may include names, task titles, progress reports and evidence. Do not dictate secrets or enable cloud reading for projects whose messages must stay local. The built-in checks for common credential formats cannot detect every secret.

## Enable Gemini on the local server

1. Set `COMPANY_BOARD_GEMINI_KEY` in the server process environment through your usual secret manager. Keep it out of browser settings, screenshots, shell history and project files.
2. Optionally set `COMPANY_BOARD_GEMINI_MODEL`. The default is `gemini-live-1`. The other supported value is `gemini-4-live`. Unsupported values disable cloud voice. See [Google's Live model guide](https://aistudio.google.com/docs/live-api) for model availability. Access, region, quotas and charges depend on your account.
3. Restart the local server. Open the board in a browser that supports Web Audio, AudioWorklet, WebSocket and microphone access. Select a Gemini mode. No microphone request is made until you press and hold.
4. Hold the microphone with a mouse or touch. With keyboard focus on that button, hold Space or Enter. Grant browser permission if prompted. If the prompt interrupts the hold, press again once permission is granted. Release to finish, or press Escape to cancel.

Remove the key from the server process environment and restart to disable Gemini. The voice menu only reports local configuration. It does not check account access or billing.

## What the board sends

The server requests a [single-use token](https://aistudio.google.com/docs/live-api/ephemeral-tokens) for each hold or readout. The saved member's voice, model and mode-specific instructions are bound to that token. The server allows 60 seconds to open a session and requests expiry after 180 seconds. The browser uses the temporary token to connect to [Google's constrained WebSocket endpoint](https://aistudio.google.com/api-reference/live#ephemeral-auth-tokens). Treat browser network traces as sensitive. The long-lived key stays on the server.

The microphone supplies 20 ms packets of 16 kHz mono PCM to the session. Releasing the button stops the media tracks immediately and drops queued packets. The browser can still receive the transcription of audio already sent. Blur, cancellation, hiding the tab or closing the answer form discards any pending dictation. Holds time out after 60 seconds. Audio is processed in memory. The board stores a submitted transcript as ordinary project text.

Only a saved message from an active member can trigger a readout. Owner and system messages, initial history, messages over 1200 characters and likely credentials are skipped. The session receives a single message, which may itself contain project details. The board compares the provider's output transcript with the saved text before playback and skips mismatches. This check cannot guarantee exact pronunciation. The saved message remains the record of work. A generated reply cannot mark tasks complete or choose a decision.

## Troubleshooting and offline checks

- If the Gemini options are missing, check the server configuration and browser support. If a hold ends before the connection opens, wait for the prompt and try another hold. A canceled hold never uploads its pending packets later.
- If device voices are silent, check that a local voice for the message language is installed. The board excludes browser voices marked as remote.
- If a readout fails or the service rate-limits a session, read the message in chat. Voice errors do not automatically retry or change project state.

Run `node --test test/voice.test.mjs test/voice-client.test.mjs` to exercise token constraints, cancellation, message selection, simulated playback and audio conversion. These tests use simulated media and transport. They do not establish account access or validate speech quality.
