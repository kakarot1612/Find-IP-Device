# Cisco Camera Port Tracer

Ứng dụng web chạy cục bộ để tìm switch và port vật lý của camera từ địa chỉ IP. Ứng dụng **không dùng AI**, không dùng cloud và không lưu mật khẩu.

## Chức năng

Ứng dụng có hai tab:

1. **Tìm port** — dò đường đi của một IP (camera/thiết bị) xuyên qua nhiều tầng switch Cisco bằng ARP, MAC address-table, CDP/LLDP để tìm switch và port vật lý cuối cùng.
2. **Config Manager** — quản lý danh sách switch (thêm/sửa/xóa/nhập CSV), soạn lệnh cấu hình và thực thi hàng loạt (Test Ping, Test SSH, Áp dụng cấu hình), kèm lưu/mở dự án JSON. Credential từng switch được lưu trong trình duyệt (plaintext) giống app desktop gốc — chỉ nên dùng trong mạng quản trị tin cậy.

## Luồng xử lý

1. SSH vào Core switch.
2. Chạy `show ip arp <CAMERA-IP>` để lấy MAC và VLAN.
3. Chạy `show mac address-table address <MAC>` để lấy port.
4. Dùng CDP, sau đó LLDP, để xác định switch kế tiếp.
   - Nếu MAC nằm trên `Port-channel`, app chạy `show etherchannel summary`, lấy member forwarding `(P)` và dò CDP/LLDP trên từng physical member.
5. SSH vào switch kế tiếp và lặp lại cho đến khi không còn switch downstream.
6. Trả về thiết bị và port cuối cùng của camera.

Nếu MAC nằm trên port có `Operational Mode: ... access`, app kết luận ngay đó là port camera và không chạy CDP/LLDP trên port access. CDP/LLDP chỉ được dùng cho trunk, Port-channel hoặc uplink chưa xác định.

Ứng dụng hỗ trợ đường đi nhiều tầng như `CORE → DISTRIBUTION → ACCESS → CAMERA`.

## Dò danh sách camera

- Nhập nhiều IP, mỗi IP một dòng, hoặc import file `.txt` / `.csv`.
- App dò tuần tự để tránh tạo tải SSH đồng thời lên hệ thống switch.
- Một camera lỗi không làm dừng các camera còn lại.
- Bảng kết quả hiển thị IP, MAC, VLAN, switch đích, port, số hop và trạng thái.
- Nút `Xuất CSV` lưu cả đường đi qua các switch và nội dung lỗi của từng camera.
- Mỗi lần hỗ trợ tối đa 1000 IP; IP trùng và dòng sai được đánh dấu riêng.

## Yêu cầu

- Node.js 20 trở lên.
- Máy chạy ứng dụng truy cập được TCP/22 tới tất cả switch.
- Cùng một tài khoản SSH truy cập được các switch trong đường đi.
- Tài khoản có quyền chạy lệnh `show`; nhập Enable password nếu thiết bị yêu cầu.
- CDP hoặc LLDP phải cung cấp IP quản trị của switch kế tiếp.

## Cài đặt và chạy

Cấu hình tài khoản dùng chung cho Core và toàn bộ switch downstream:

```powershell
.\setup-credentials.ps1
```

Script mã hóa username, password và enable password bằng Windows DPAPI. File mã hóa chỉ giải mã được bởi đúng Windows user trên máy đã tạo nó. Không lưu credential vào `.env` dạng plaintext.

Cách chạy trên Windows: nhấp đúp `start-app.cmd`. Launcher giải mã credential vào biến môi trường **chỉ của tiến trình app**, sau đó mở trình duyệt.

Hoặc chạy thủ công:

```powershell
npm install
npm start
```

Mở `http://127.0.0.1:3030` trên trình duyệt.

Chạy kiểm thử:

```powershell
npm test
```

## Chạy trên máy chủ bằng Docker

Máy chủ cần Docker Engine với Docker Compose plugin và quyền kết nối TCP/22 tới các switch. App chạy trong container Linux; credential Windows DPAPI trong config/credentials.json không dùng được trong container.

Tạo các file secret trên máy chủ. Thư mục secrets/ đã được Git bỏ qua; không commit nội dung các file này:

~~~sh
mkdir -p secrets
touch secrets/ssh_username secrets/ssh_password secrets/ssh_private_key \
  secrets/ssh_key_passphrase secrets/enable_password
chmod 600 secrets/*
nano secrets/ssh_username
nano secrets/ssh_password
~~~

Điền username và một trong hai cách xác thực: mật khẩu trong ssh_password, hoặc private key trong ssh_private_key. Nếu dùng key có passphrase, điền ssh_key_passphrase; nếu switch yêu cầu enable password, điền enable_password. Các file không dùng có thể để trống. Bảo vệ thư mục secrets/ trên máy chủ và chỉ cấp quyền đọc cho quản trị viên.

Pull mã nguồn rồi build và chạy:

~~~sh
git clone <URL-repository>
cd <thư-mục-repository>
docker compose up -d --build
docker compose ps
curl http://127.0.0.1:3030/api/health
~~~

Compose chỉ publish cổng trên 127.0.0.1 của máy chủ. Từ máy quản trị, dùng SSH tunnel rồi mở http://127.0.0.1:3030:

~~~sh
ssh -L 3030:127.0.0.1:3030 <user>@<server>
~~~

Nếu cần đặt reverse proxy trên cùng máy chủ, proxy tới 127.0.0.1:3030 và bật xác thực ở proxy. App không có màn hình đăng nhập; không publish trực tiếp ra Internet hoặc mạng người dùng.

Xem log và cập nhật phiên bản:

~~~sh
docker compose logs -f app
git pull
docker compose up -d --build
~~~

Compose mount credential dạng secret file vào container; entrypoint đọc file rồi chạy Node với user không đặc quyền. Docker secrets dạng file trên một máy chủ vẫn được lưu trên filesystem host, vì vậy cần giữ quyền truy cập thư mục chặt chẽ.

## Đăng nhập quản trị

Ứng dụng có màn hình đăng nhập quản trị (tài khoản admin dùng chung). Mặc định là `admin` / `admin` khi chưa cấu hình — hãy đổi ngay:

- **Windows:** chạy `setup-credentials.ps1` để lưu `adminUsername` / `adminPassword` (mã hóa DPAPI), launcher `start-app.ps1` sẽ giải mã vào biến môi trường `ADMIN_USERNAME` / `ADMIN_PASSWORD`.
- **Docker:** đặt nội dung vào secret `secrets/admin_username` và `secrets/admin_password`.
- **Thủ công:** đặt biến môi trường `ADMIN_USERNAME` / `ADMIN_PASSWORD` trước khi chạy `npm start`.

Phiên đăng nhập dùng cookie `HttpOnly` + `SameSite=Strict`, hết hạn sau 8 giờ. Toàn bộ API (trừ `/api/health`, `/api/session`, `/api/login`) đều yêu cầu đăng nhập.

## API tìm switch/port cho camera (tích hợp app ngoài)

Endpoint `POST /api/camera-ports` trả về **JSON** (không phải NDJSON) để app quản lý camera gọi trực tiếp, tìm switch + port cho **1 hoặc nhiều camera** cùng lúc.

**Xác thực:** dùng session đăng nhập (cookie) **hoặc** API key. Để dùng API key, đặt biến môi trường `ADMIN_API_KEY=<chuỗi ngẫu nhiên dài>` rồi gửi header `X-API-Key: <key>`. Khi chưa đặt `ADMIN_API_KEY`, chỉ session đăng nhập được dùng.

**Request:**
```json
{
  "cameraIps": ["10.0.63.125", "10.0.63.126"],
  "coreHost": "10.0.254.1",
  "maxHops": 8,
  "timeoutMs": 15000
}
```

**Response (HTTP 200):**
```json
{
  "ok": true,
  "total": 2,
  "succeeded": 1,
  "failed": 1,
  "results": [
    {
      "cameraIp": "10.0.63.125",
      "status": "success",
      "switchName": "SW-CAM-07",
      "switchIp": "10.0.254.107",
      "port": "Gi1/0/18",
      "mac": "581c.f87b.47c9",
      "vlan": 63,
      "hops": 2,
      "path": "CORE [10.0.254.1] Po99 -> SW-CAM-07 [10.0.254.107] Gi1/0/18"
    },
    {
      "cameraIp": "10.0.63.126",
      "status": "error",
      "error": "Không tìm thấy ARP cho 10.0.63.126 trên Core.",
      "errorCode": "ARP_NOT_FOUND"
    }
  ]
}
```

- `cameraIps`: 1 → 1000 IP.
- `coreHost`: IP/hostname Core switch (tùy chọn — mặc định `10.0.16.3`, đổi qua biến môi trường `CORE_HOST`).
- Kết quả trả theo **đúng thứ tự** IP đầu vào; một camera lỗi không làm hỏng các camera còn lại.

**Ví dụ bằng curl:**
```sh
curl -X POST http://127.0.0.1:3030/api/camera-ports \
  -H 'Content-Type: application/json' \
  -H 'X-API-Key: YOUR_ADMIN_API_KEY' \
  -d '{"cameraIps":["10.0.63.125"],"coreHost":"10.0.254.1"}'
```

**Ví dụ bằng Python (requests):**
```python
import requests
r = requests.post('http://127.0.0.1:3030/api/camera-ports',
    headers={'X-API-Key': 'YOUR_ADMIN_API_KEY'},
    json={'cameraIps': ['10.0.63.125', '10.0.63.126'], 'coreHost': '10.0.254.1'})
for row in r.json()['results']:
    if row['status'] == 'success':
        print(row['cameraIp'], '->', row['switchName'], row['port'])
    else:
        print(row['cameraIp'], '-> LỖI:', row['error'])
```

## API đẩy lệnh config cho thiết bị (app C# / IT)

Endpoint `POST /api/exec` để app IT (C#) đẩy lệnh CLI tới thiết bị Cisco (VD WLC 9800) bằng credential AD của từng IT. Tự phát hiện lỗi CLI (trùng username, invalid input…).

**Xác thực:** gửi header `X-API-Key` (xem mục trên).

**Request:**
```json
{
  "deviceIp": "10.0.63.210",
  "username": "it.user",
  "password": "mat-khau-AD",
  "secret": "",
  "deviceType": "cisco_xe",
  "commands": [
    "username 34fe7734f7c7 mac aaa attribute list MAC-Staff wlan-profile-name BPVN_STAFF description WHSophie"
  ],
  "save": true
}
```

**Response (HTTP 200):**
```json
{
  "ok": true,
  "message": "Áp dụng OK (1 lệnh)",
  "deviceIp": "10.0.63.210",
  "results": [
    { "command": "username 34fe7734f7c7 ...", "ok": true, "output": "", "error": null }
  ]
}
```

Khi trùng username, `ok` = `false` và `error` chứa nội dung lỗi (VD `% A local user with this name already exists`).

**Ví dụ C# (.NET):**
```csharp
using var client = new HttpClient();
client.DefaultRequestHeaders.Add("X-API-Key", "YOUR_ADMIN_API_KEY");
var payload = new {
    deviceIp = "10.0.63.210",
    username = "it.user",
    password = "mat-khau-AD",
    deviceType = "cisco_xe",
    commands = new[] { "username 34fe7734f7c7 mac aaa attribute list MAC-Staff wlan-profile-name BPVN_STAFF description WHSophie" }
};
var content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json");
var res = await client.PostAsync("http://10.0.60.250:3030/api/exec", content);
Console.WriteLine(await res.Content.ReadAsStringAsync());
```

- `deviceType`: `cisco_xe` cho WLC 9800, `cisco_ios` / `cisco_nxos` cho switch, `cisco_aireos` cho WLC 5500 (AireOS — gõ lệnh trực tiếp, lưu bằng `save config`).
- `save`: `true` = tự lưu cấu hình sau khi xong lệnh (IOS-XE: `write memory`, AireOS: `save config`); đặt `false` nếu không muốn lưu.
- Với `cisco_aireos`, lệnh được chạy trực tiếp ở prompt (không `configure terminal`). Ví dụ lệnh MAC filter WLC 5500: `config macfilter add <MAC> 5 dyn interface wifi staff <description>`.

## API thêm MAC vào DaloRADIUS/FreeRADIUS (hệ WiFi PDA)

Endpoint `POST /api/radius/mac` để app IT thêm 1 MAC vào FreeRADIUS (MAC authentication) — ghi trực tiếp vào database `radcheck` + `radusergroup` + `userinfo`.

**Cấu hình kết nối DB** (biến môi trường, dùng trong Docker `environment`):
```
RADIUS_DB_HOST=10.x.x.x
RADIUS_DB_PORT=3306
RADIUS_DB_USER=radius
RADIUS_DB_PASSWORD=****
RADIUS_DB_NAME=radiusdb
```

**Xác thực:** gửi header `X-API-Key`.

**Request:**
```json
{
  "mac": "c8:12:0b:d9:c0:09",
  "description": "TV-DF dai 02",
  "group": "VLAN16_QR",
  "department": "",
  "notes": "Ticket #1024",
  "createdBy": "API_Gateway"
}
```

- `description` chính là giá trị ghi vào `userinfo.firstname` (tên/địa chỉ thiết bị hiển thị trên DaloRADIUS).
- Không có `description` thì fallback về `deviceName` → `firstname`.

**Response:**
```json
// Thành công
{ "ok": true, "code": "CREATED", "message": "Đã thêm MAC c8120bd9c009 vào RADIUS.", "mac": "c8120bd9c009", "group": "VLAN16_QR" }

// Trùng MAC
{ "ok": false, "code": "ALREADY_EXISTS", "message": "MAC c8120bd9c009 đã tồn tại trong RADIUS." }

// MAC sai định dạng (HTTP 400)
{ "ok": false, "code": "INVALID_MAC", "error": "..." }
```

- MAC nhận vào **cả 2 định dạng** `aa:bb:cc:dd:ee:ff` hoặc `aabbccddeeff`; hệ thống tự thêm **cả 2 bản ghi** vào `radcheck` và `radusergroup` (liền + có dấu `:`).
- `userinfo` chỉ ghi 1 bản ghi (dùng dạng liền làm key hiển thị).
- Giao dịch **nguyên tử**: ghi cả 3 bảng, nếu lỗi giữa chừng thì rollback.
- `group` mặc định `VLAN16_QR`.

**Xử lý hay dùng trong app C#:** xét `code == "ALREADY_EXISTS"` để báo "MAC đã tồn tại".

## Tích hợp Wi-Fi Planner (Wifi-Analyzer) qua tab iframe

Tab **"Wi-Fi Planner"** nhúng giao diện của repo [Wifi-Analyzer](https://github.com/kakarot1612/Wifi-Analyzer) (React) vào một iframe. Backend FastAPI của Wifi-Analyzer chạy kèm riêng.

### Cách chạy trên server

**1. Clone + chạy backend FastAPI:**
```sh
cd /opt
git clone https://github.com/kakarot1612/Wifi-Analyzer.git
cd Wifi-Analyzer/backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
# chạy backend (cổng 8000)
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

**2. Build frontend React:**
```sh
cd ../frontend
npm install
npm run build          # ra thư mục frontend/dist
```

**3. Serve frontend + proxy /api bằng nginx (cổng 8080):**
```nginx
server {
  listen 8080;
  root /opt/Wifi-Analyzer/frontend/dist;
  index index.html;
  location /api/ { proxy_pass http://127.0.0.1:8000; }
  location / { try_files $uri /index.html; }
}
```

**4. Báo URL cho tool này:** trong `docker-compose.yml` của Find-IP-Device, đặt:
```yaml
environment:
  - WIFI_ANALYZER_URL=http://10.0.60.250:8080
```

Rồi `docker compose up -d --build` → mở tool → tab **"Wi-Fi Planner"** sẽ hiển thị giao diện Wifi-Analyzer trong iframe.

> Backend FastAPI của Wifi-Analyzer đã bật CORS `*`, nên iframe gọi `/api` cùng gốc (qua nginx 8080) sẽ hoạt động.

## Bảo mật

- Server mặc định chỉ lắng nghe trên `127.0.0.1`, không mở ra LAN.
- Mật khẩu và private key chỉ tồn tại trong bộ nhớ trong lúc dò.
- Trình duyệt chỉ lưu Core IP, username, timeout và giới hạn hop; không lưu bí mật.
- SSH host key chưa được pin. Chỉ chạy ứng dụng trong mạng quản trị đáng tin cậy.
- Ứng dụng ưu tiên thuật toán SSH hiện đại. Nếu switch Cisco cũ không tương thích, ứng dụng tự thử lại bằng KEX/cipher legacy (SHA-1/CBC) trong mạng quản trị nội bộ.

## Giới hạn hiện tại

- Port-channel có thể cần bật CDP/LLDP trên logical interface hoặc bổ sung xử lý member port tùy thiết kế mạng.
- Nếu switch kế tiếp không quảng bá IP quản trị qua CDP/LLDP, ứng dụng sẽ dừng và báo rõ vị trí.
- Camera hoặc thiết bị đầu cuối quảng bá LLDP không được truy cập SSH nếu không được nhận diện là switch/bridge/router.
