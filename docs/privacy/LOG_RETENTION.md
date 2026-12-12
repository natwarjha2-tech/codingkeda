# Log retention and time sync (server setup)

You run these steps on the EC2 server. Nothing here changes application code or the database.

## Why

- The Privacy Policy (section 5) says security and access logs are kept **at least 1 year**, then deleted. The server must do exactly that.
- CERT-In (directions of 28 April 2022) requires system logs to be kept for **180 days** inside India, and server clocks to be synced to the NIC or NPL time servers.
- DPDP Rules 2025 ask for logs of data processing to be kept for one year.
- One year satisfies all three, so use **365 days** everywhere below. EC2 in Mumbai (ap-south-1) is inside India.

Do not put passwords, OTPs, tokens or full card/UPI details in logs. The app already avoids this. If you find one in a log, tell me.

## Step 1. Check what exists

```
ls -lh /var/log/nginx/
ls -lh ~/.pm2/logs/
cat /etc/logrotate.d/nginx
df -h /
```

Note the disk free space first. A year of compressed logs is normally small, but check.

## Step 2. nginx logs (access and error)

Edit `/etc/logrotate.d/nginx` so it keeps 365 daily files, compressed. Keep the `postrotate` block that your distribution already has, and change only these lines:

```
daily
rotate 365
compress
delaycompress
missingok
notifempty
```

Test without changing anything:

```
sudo logrotate -d /etc/logrotate.d/nginx
```

`-d` is a dry run. It only prints what would happen.

## Step 3. PM2 application logs

PM2 logs do not rotate by default and can fill the disk. Install the rotation module as the same user that runs PM2:

```
pm2 install pm2-logrotate
pm2 set pm2-logrotate:max_size 50M
pm2 set pm2-logrotate:retain 365
pm2 set pm2-logrotate:compress true
pm2 set pm2-logrotate:rotateInterval '0 0 * * *'
```

`retain 365` keeps 365 rotated files. With `max_size 50M` a very busy day can make several files, so check disk use after a week with `du -sh ~/.pm2/logs`. If it grows too fast, raise `max_size` or ask me to reduce noisy log lines.

## Step 4. Time sync (CERT-In)

Use chrony and point it at the NIC and NPL servers. Install if it is missing:

- Amazon Linux: `sudo dnf install -y chrony`
- Ubuntu: `sudo apt install -y chrony`

In the chrony config (`/etc/chrony.conf` on Amazon Linux, `/etc/chrony/chrony.conf` on Ubuntu) add:

```
server samay1.nic.in iburst
server samay2.nic.in iburst
server time.nplindia.org iburst
```

Then:

```
sudo systemctl enable --now chronyd     # Ubuntu: chrony
chronyc sources -v
chronyc tracking
```

`chronyc sources` should list the three servers. If the NIC or NPL servers cannot be reached from AWS, keep Amazon Time Sync (169.254.169.123) as a fallback line and tell your lawyer, because the direction names the Indian servers.

## Step 5. Keep logs safe

- Logs hold IP addresses, so only the server admin should read them: `sudo chmod 640` on the log files and `sudo chown root:adm` where your system uses that group.
- Logs stay on the server in Mumbai. Do not ship them to a service outside India without telling us, because the Privacy Policy lists where data goes.
- Optional, later: copy rotated logs nightly to a private S3 bucket in ap-south-1 with a 365-day lifecycle rule, so a lost server does not lose the logs.

## Step 6. Check it worked (after a few days)

```
ls -lh /var/log/nginx/ | head
pm2 ls
du -sh ~/.pm2/logs
chronyc tracking
```

Rotated nginx files should appear with a `.gz` ending and PM2 should show rotated logs. `chronyc tracking` should show a small "System time" offset.

## Record it

When this is done, write the date and your name at the bottom of this file, so you can show it in an audit.

Done on: ____________  by: ____________
