# SoraLink cabin Wi-Fi test

Connect the Mac and phones to the same Wi-Fi network. Use a network that allows devices to reach one another. Disconnect the router’s internet uplink for the offline test and keep Wi-Fi enabled.

## Find the Mac’s address

From the SoraLink project root, run `ipconfig getifaddr en0`. Use the current Wi-Fi address in the URLs and certificate setup. Use `networksetup -listallhardwareports` to identify the Wi-Fi interface if your Mac uses an interface other than `en0`.

## Set up trusted HTTPS for microphones

Create a local certificate authority and an IP certificate. Run these commands from the project root before opening the app on the phones. The project’s Git ignore rules cover this directory.

```sh
lan_ip="$(ipconfig getifaddr en0)"
tls_dir="$PWD/frontend/.env-cabin-tls"
mkdir -p "$tls_dir"
(
  umask 077
  cd "$tls_dir" || exit
  openssl req -x509 -newkey rsa:2048 -nodes -sha256 -days 365 \
    -subj '/CN=SoraLink Cabin Test CA' \
    -addext 'basicConstraints=critical,CA:TRUE,pathlen:0' \
    -addext 'keyUsage=critical,keyCertSign,cRLSign' \
    -keyout ca.key -out ca.pem
  openssl req -new -newkey rsa:2048 -nodes -sha256 \
    -subj "/CN=$lan_ip" -keyout server.key -out server.csr
  printf 'subjectAltName=IP:%s\nextendedKeyUsage=serverAuth\nkeyUsage=digitalSignature,keyEncipherment\nbasicConstraints=CA:FALSE\n' "$lan_ip" > server.ext
  openssl x509 -req -in server.csr -CA ca.pem -CAkey ca.key -CAcreateserial \
    -days 30 -sha256 -extfile server.ext -out server.pem
  openssl x509 -in ca.pem -outform DER -out SoraLink-Cabin-CA.cer
)
```

Transfer only `SoraLink-Cabin-CA.cer` to each test phone. Keep the private keys on the Mac. If the IP changes, issue a new server certificate with the new IP using the existing CA.

- **iOS Safari.** Install the downloaded certificate profile in Settings → General → VPN & Device Management. Then enable full trust under Settings → General → About → Certificate Trust Settings. Open the HTTPS URL without a certificate warning and allow microphone access.
- **Android Chrome.** Install the file as a CA certificate in Settings → Security and privacy → More security settings → Install a certificate. Menu names vary by device. Open the HTTPS URL without a certificate warning and allow microphone access. Managed phones may block user-installed CAs.

## Start the app

Use two terminals in the project root. If an existing manually started backend already uses the correct interpreter and port, stop it with Ctrl-C in its terminal before starting a replacement. Use the configured local crew code. The commands use the existing database and invitations.

**Terminal 1 — Flask**

```sh
lan_ip="$(ipconfig getifaddr en0)"
HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 SORALINK_DEBUG=0 \
  SORALINK_HOST=127.0.0.1 SORALINK_PORT=5001 \
  SORALINK_CORS_ORIGINS="https://$lan_ip:3000" \
  backend/.venv-ai/bin/python backend/run.py
```

**Terminal 2 — Vite**

```sh
lan_ip="$(ipconfig getifaddr en0)"
tls_dir="$PWD/frontend/.env-cabin-tls"
SORALINK_VITE_HOST="$lan_ip" PORT=3000 \
  SORALINK_BACKEND_URL=http://127.0.0.1:5001 \
  SORALINK_VITE_TLS_CERT="$tls_dir/server.pem" \
  SORALINK_VITE_TLS_KEY="$tls_dir/server.key" \
  npm --prefix frontend run dev
```

- Passenger: [https://LAN_IP:3000/](https://LAN_IP:3000/)
- Crew: [https://LAN_IP:3000/crew](https://LAN_IP:3000/crew)

The Vite server binds only to the Wi-Fi address. An existing listener bound only to `127.0.0.1:3000` can coexist. For a screen-only HTTP check, omit both TLS variables and use the matching `http://` origin for Flask. The HTTP LAN URL cannot provide microphone access. If the Mac can open the LAN URL and phones cannot, check the macOS firewall’s incoming access for Node and the Wi-Fi network’s client isolation setting.

## Test and stop

1. Use a different passenger invitation on each phone, such as `12A` / `DEMO-12A`, `12B` / `DEMO-12B`, and `12C` / `DEMO-12C`. Open the crew link on the crew phone.
2. Turn off the internet uplink and disable cellular data on the phones. Keep Wi-Fi connected. Reload each page to check that login and requests still reach the Mac.
3. Submit one request per passenger. Acknowledge and complete one in the crew queue. Confirm that only its passenger sees that request and status change.
4. Record a passenger request and confirm it after review. Record a crew announcement, check the text, try Test Audio, broadcast, and check the banner and audio on each passenger phone.
5. Press Ctrl-C in the Vite terminal, then in the Flask terminal. Remove the test CA from the phones after the test.
