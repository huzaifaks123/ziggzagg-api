# ZiggZagg Technologies · Support lab

A small Node.js API and same-origin support form for api.ziggzagg.bar.
The existing website and Zoho mail records stay unchanged. Use sample data only.
There is no email delivery, user login or public ticket lookup.

## Try it first

From the extracted project directory, using Node.js 24 and npm, run

```sh
npm test
npm run demo
```

Open http://127.0.0.1:3000/ and submit a sample issue. Demo mode keeps only
the last 50 tickets in memory and clears them on exit. Press Ctrl+C to stop.
The demo and contract tests work without installing dependencies. Two
“Request failed unavailable” lines during the tests simulate database outages.

| Request | Expected result |
|---|---|
| GET / | Support form |
| GET /health | 200 if Node responds |
| GET /ready | 200 when the store is readable, 503 on database failure |
| POST /api/tickets | 201 with a ticket ID and mode |
| GET /api/tickets | 405 to prevent public listing |

```sh
curl -i http://127.0.0.1:3000/api/tickets -H 'Content-Type: application/json' \
  -d '{"email":"test@example.com","subject":"Login","message":"Page did not load"}'
```

## Public GitHub repo

Create an empty public repository named ziggzagg-api. Skip initial files.
From the extracted directory on your Mac, replace YOUR_USERNAME below.
Use your own signed-in GitHub account to push. Review the staged files before committing.

```sh
git init -b main
git add .gitignore .github README.md package*.json *.js deploy public
git diff --cached --stat
git commit -m "Add ZiggZagg support API and deployment files"
git remote add origin https://github.com/YOUR_USERNAME/ziggzagg-api.git
git push -u origin main
```

The private flag in package.json prevents accidental npm publication. GitHub
visibility is independent. GitHub Actions runs tests with a disposable MySQL
database. Its test credentials are for CI only. Never commit real credentials,
database exports or SSH keys. Use a GitHub no-reply commit address if desired.

## Ubuntu deployment on the existing EC2 host

Run these steps on Ubuntu as ubuntu. The deploy user already owns the empty
backend directory. Review the code before installing it. No extra AWS resources
are needed. Existing EC2 usage continues consuming credits.

### 1. Check capacity and prerequisites

```sh
free -h
df -h /
swapon --show
command -v git node npm mysql
node -v
sudo ls -la /var/www/ziggzagg/backend
```

The service expects Node 24 at /usr/bin/node and npm available to deploy.
If missing, install a supported system-wide Node release first. With only
1 GiB RAM and no swap, check available memory before installing MySQL.
For a fresh small lab, if swap is absent, /swapfile is unused and there
is at least 3 GiB free, you can reserve 1 GiB on the existing disk once.

```sh
sudo install -m 600 /dev/null /swapfile
sudo fallocate -l 1G /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
swapon --show
```

### 2. Clone without a token

```sh
sudo -iu deploy
git clone https://github.com/YOUR_USERNAME/ziggzagg-api.git /var/www/ziggzagg/backend
cd /var/www/ziggzagg/backend
npm ci --omit=dev --ignore-scripts
npm test
exit
```

### 3. Set up local MySQL once

For a fresh Ubuntu MySQL installation with local sudo administration, run
the following. Keep ports 3306 and 3000 closed in both firewalls. Verify
MySQL listens on loopback only before proceeding.

```sh
sudo apt update
sudo apt install mysql-server
sudo ss -ltnp | grep mysql
sudo cat /var/www/ziggzagg/backend/deploy/schema.sql | sudo mysql
```

Run this block once. It creates a dedicated user and a root-only environment
file. If the user or file already exists, stop and check your previous setup.

```sh
sudo bash <<'SETUP'
set -eu
umask 077
set -C
test ! -e /etc/ziggzagg-api.env
pw=$(openssl rand -hex 24)
mysql <<SQL
CREATE USER 'zz_api'@'127.0.0.1' IDENTIFIED BY '$pw';
GRANT INSERT, SELECT (id) ON zz_lab.tickets TO 'zz_api'@'127.0.0.1';
SQL
printf 'DB_PASSWORD=%s\n' "$pw" > /etc/ziggzagg-api.env
SETUP
```

### 4. Start and verify

```sh
sudo install -m 644 /var/www/ziggzagg/backend/deploy/ziggzagg.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now ziggzagg
sudo systemctl status ziggzagg --no-pager
curl -i http://127.0.0.1:3000/ready
```

Expect mode mysql. Run the sample POST above, then verify the receipt in MySQL.

```sh
sudo mysql -e 'SELECT id, created_at FROM zz_lab.tickets ORDER BY created_at DESC LIMIT 3'
sudo journalctl -u ziggzagg -n 30 --no-pager
```

### 5. Publish the lab only when ready

In GoDaddy add an A record named api pointing to the instance's current
public IPv4. Verify it after any stop/start. Keep the existing website and
mail records. Allow HTTP and HTTPS through AWS and UFW. Restrict SSH to your
own current IP in AWS. Check that no other site already handles the API name.
The following assumes Certbot with the Nginx plugin is installed.

```sh
getent ahostsv4 api.ziggzagg.bar
sudo install -m 644 /var/www/ziggzagg/backend/deploy/nginx.conf /etc/nginx/sites-available/zz-api
sudo ln -s /etc/nginx/sites-available/zz-api /etc/nginx/sites-enabled/zz-api
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d api.ziggzagg.bar --redirect
curl -i https://api.ziggzagg.bar/ready
```

Visit https://api.ziggzagg.bar/ only after HTTPS works. Link to it from
the main site if desired. Rate limits apply per IP. Anyone can submit
tickets, so monitor disk space and disable the lab after practice with
`sudo systemctl stop ziggzagg`. This stops the API only. EC2 keeps running.

## Small-instance settings and credit checklist

The server runs one Node process. No background polling, Docker, PM2 or
separate database instance is required. The service sets V8 old space to
64 MiB. Total resident memory can exceed that value. The pool uses at most
one MySQL connection and releases it after about 30 seconds idle.

On a fresh lab-only MySQL 8 server you can reduce the buffer pool, limit
connections and disable performance instrumentation. This reduces diagnostics
and can reduce throughput. Do this before starting the API. Skip for shared DBs.

```sh
sudo install -m 644 /var/www/ziggzagg/backend/deploy/zz-lab.cnf /etc/mysql/mysql.conf.d/
sudo mysqld --validate-config && sudo systemctl restart mysql
sudo systemctl status mysql --no-pager
free -h
ps -C node,mysqld,nginx -o comm,rss,pcpu
```

RSS is in KiB. To undo the optional tuning, move zz-lab.cnf out of that
folder and restart MySQL.

1. Use local demo mode for practice when you do not need a live website.
2. When downtime is OK, choose EC2 → Instances → zz-lab-web-01 → Instance state → Stop instance. Check for Stopped. Avoid Terminate.
3. This takes the site and API offline. Disk storage still consumes credits. Keep track of credits and the Free plan expiry in Billing.
4. Remove DNS records pointing to released IPs while offline. On start, check the current EC2 public IP, update the relevant GoDaddy A records, reconnect via SSH and check /ready. Preserve Zoho records.
