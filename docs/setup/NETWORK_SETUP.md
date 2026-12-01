# MacBook and phone over cabin Wi-Fi

Use the MacBook as the cabin host. Connect passenger and crew devices to the same Wi-Fi network. The tested voice profile uses Python 3.13.18 at `backend/.venv-ai`, Flask on loopback port 5001, and Vite HTTPS on the Wi-Fi IP at port 3000. Install dependencies and [local model exports](../../models/README.md) first.

## Use the current IP and certificate

Run `ipconfig getifaddr en0` in a regular macOS terminal. If it prints no IP, check Wi-Fi or find the interface with `networksetup -listallhardwareports`. The server certificate must contain that address as an **IP SAN**. Check the certificate SAN and expiry from the clone root.

```bash
openssl x509 -in frontend/.env-cabin-tls/server.pem -noout -dates -text |
  grep -E 'notBefore|notAfter|IP Address'
```

Reuse a valid matching certificate. The trust store on each client needs the public test CA. On macOS, import the public CA in Keychain Access and set certificate trust for the test. On iOS, install the public CA profile under **Settings > General > VPN & Device Management** and enable full trust under **Settings > General > About > Certificate Trust Settings**. On Android, use the system CA installation settings. Open the HTTPS page without a certificate warning and grant microphone access when prompted. Managed devices may restrict CA installation.

### For a new test environment

Use an existing test CA if available. To create a new dedicated CA for a fresh setup, run the following only in an empty TLS directory. Transfer only the public `SoraLink-Cabin-CA.cer` to client devices.

```bash
tls_dir="$PWD/frontend/.env-cabin-tls"
mkdir -p "$tls_dir"
(
  umask 077
  cd "$tls_dir" || exit
  test ! -e ca.key && test ! -e ca.pem || exit 1
  openssl req -x509 -newkey rsa:2048 -nodes -sha256 -days 365 \
    -subj '/CN=SoraLink Cabin Test CA' \
    -addext 'basicConstraints=critical,CA:TRUE,pathlen:0' \
    -addext 'keyUsage=critical,keyCertSign,cRLSign' \
    -keyout ca.key -out ca.pem &&
  openssl x509 -in ca.pem -outform DER -out SoraLink-Cabin-CA.cer
)
```

### Issue the leaf certificate or replace it after an IP change

This signs a certificate for the current IP with the existing CA. It creates `server.key` only if it is missing. Use it on first setup, after an IP change, or before the leaf expires. Keep the CA and server private keys on the host.

```bash
lan_ip="$(ipconfig getifaddr en0)"
tls_dir="$PWD/frontend/.env-cabin-tls"
(
  umask 077
  test -n "$lan_ip" || exit 1
  cd "$tls_dir" || exit
  if [ ! -f server.key ]; then
    openssl genrsa -out server.key 2048 || exit
  fi
  openssl req -new -key server.key -subj "/CN=$lan_ip" -out server.csr &&
  printf 'subjectAltName=IP:%s\nextendedKeyUsage=serverAuth\nkeyUsage=digitalSignature,keyEncipherment\nbasicConstraints=CA:FALSE\n' "$lan_ip" > server.ext &&
  openssl x509 -req -in server.csr -CA ca.pem -CAkey ca.key \
    -CAcreateserial -days 30 -sha256 -extfile server.ext -out server.pem
)
```

If the existing CA stays trusted, renewal of the leaf needs no CA reinstall. Restart Vite with the new certificate. If the address changed, restart Flask with the matching origin and update bookmarks on the devices.

## Start in two terminals

Set `SORALINK_COOKIE_SECURE=1` and the private crew code in the root `.env`. Use a clone-specific absolute path if the project lives elsewhere. Check that each terminal prints the expected Wi-Fi IP before launch.

**Terminal 1 · Flask**

```bash
cd "$(git rev-parse --show-toplevel)" || exit

lan_ip="$(ipconfig getifaddr en0)"

HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 SORALINK_DEBUG=0 \
SORALINK_HOST=127.0.0.1 \
SORALINK_PORT=5001 \
SORALINK_CORS_ORIGINS="https://$lan_ip:3000" \
backend/.venv-ai/bin/python backend/run.py
```

**Terminal 2 · Vite**

```bash
cd "$(git rev-parse --show-toplevel)" || exit

lan_ip="$(ipconfig getifaddr en0)"
tls_dir="$PWD/frontend/.env-cabin-tls"

SORALINK_VITE_HOST="$lan_ip" PORT=3000 \
SORALINK_BACKEND_URL=http://127.0.0.1:5001 \
SORALINK_VITE_TLS_CERT="$tls_dir/server.pem" \
SORALINK_VITE_TLS_KEY="$tls_dir/server.key" \
npm --prefix frontend run dev
```

- Passenger · `https://LAN_IP:3000/`
- Crew · `https://LAN_IP:3000/crew`
- Proxy health · `https://LAN_IP:3000/api/health`

Use these HTTPS URLs on both the MacBook and phone. `http://127.0.0.1:3000` has a different scheme and host, and the Vite listener binds to the LAN IP. A phone's loopback address points to the phone itself. Socket.IO compares the browser's exact origin. The app accepts a single configured `SORALINK_CORS_ORIGINS` value, without a trailing slash. Comma-separated values and wildcard mode are rejected. An unset value uses Engine.IO's same-origin policy. The React client uses HTTP long-polling through Vite.

## Check and stop

Check that devices can reach one another, the macOS firewall allows Vite to accept connections, and the ports are free. Follow the [cabin Wi-Fi checklist](../offline-cabin-test.md) to test with the WAN disconnected. Stop Vite with Ctrl-C, then stop Flask with Ctrl-C. Remove a dedicated test CA from client devices when it is no longer needed.
