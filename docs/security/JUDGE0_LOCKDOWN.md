# Judge0 lockdown (code-runner server)

Judge0 runs code that students write. If port 2358 is open to the internet, anyone can run code on that server. Close it.

The website already supports a Judge0 password: `app/lib/code-runner.ts` sends the header `X-Auth-Token` when the website has `JUDGE0_AUTH_TOKEN` set. So you only need to set the matching password on the Judge0 side.

## Step 1. Find out where Judge0 runs

On the website server:

```
grep "^JUDGE0_API_URL=" ~/codingkeda/.env
```

- If it shows `http://localhost:2358` or `http://127.0.0.1:2358`, Judge0 is on the **same server** (case A).
- If it shows another IP or name, Judge0 is on a **separate server** (case B).

## Step 2. Close the port in AWS

AWS Console, EC2, Security Groups, the group used by the Judge0 server, Inbound rules.

- Case A: delete any inbound rule for port 2358. The website reaches Judge0 over localhost and does not need it.
- Case B: allow port 2358 only from the website server's security group (or its private IP), never `0.0.0.0/0`.

Check from your own computer afterwards: `curl http://<judge0-server-ip>:2358/about` should time out.

## Step 3. Case A only: also bind Docker to localhost

In `judge0/docker-compose.yml`, change

```
    ports:
      - "2358:2358"
```

to

```
    ports:
      - "127.0.0.1:2358:2358"
```

Then restart Judge0 (`docker compose up -d` in that folder). This is a second layer in case the security group is ever opened by mistake.

## Step 4. Add a password (both cases)

1. Make a long random value, for example `openssl rand -hex 32`.
2. In the Judge0 config (`judge0.conf`, the file the compose file loads), set `AUTHN_HEADER=X-Auth-Token` and `AUTHN_TOKEN=<the value>`.
3. In `~/codingkeda/.env` on the website server, set `JUDGE0_AUTH_TOKEN=<the same value>`.
4. Restart Judge0 and then the website (`pm2 restart all`).
5. Test: `curl http://localhost:2358/about` should now be refused, and running code on the website should still work.

Do not commit the value to git.

## Step 5. Optional: reduce risk further

The compose file runs Judge0 with `privileged: true`, which Judge0's sandbox needs. Keep Judge0 on its own small server with no database credentials and no other secrets on it.

Done on: ____________  by: ____________
