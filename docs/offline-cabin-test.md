# Cabin Wi-Fi test checklist

Start the host using the [MacBook and phone setup](setup/NETWORK_SETUP.md). Use synthetic passengers and a disposable database. Record the browser version, device, test result, and any unavailable local speech voices.

1. Load the HTTPS passenger and crew pages on each device. Confirm the certificate is trusted. Grant microphone permission where needed.
2. Disconnect the internet uplink and disable cellular data on phones. Keep cabin Wi-Fi connected. Reload the portals and sign in again.
3. Sign two passengers into separate seats and sign in as crew. Submit a card or typed request from each seat. Confirm crew sees both, while each passenger sees their own request. Acknowledge and complete one in the crew queue and check the passenger status.
4. Record a passenger voice request. Verify the transcript and preview appear before the crew queue changes. Edit the transcript, choose the intent, and confirm. Verify the edited note reaches the crew queue and survives a refresh. Repeat with an urgent phrase and verify a choice is required.
5. Start a crew announcement with an empty draft and check that broadcast is disabled. Type a draft and try a silent recording. Verify the draft survives the error. Record actual speech, review the new draft, and broadcast it. Verify passengers see the text. Test read-aloud on devices with a matching local voice.
6. Disconnect one passenger from Wi-Fi while an announcement is active. End the announcement as crew and reconnect the passenger. Verify the banner clears after Socket.IO reconnects and REST reloads state.
7. Record device-specific failures separately from automated tests. Stop both servers when finished.
