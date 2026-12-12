# storeadmin

| Folder | App |
|---|---|
| `server/` | GraphQL API (Express, Apollo, Mongoose) |
| `client/` | Admin panel (React, Vite) |
| `clientweb/` | Shop website |
| `clientapp/` | React Native app, see `clientapp/README.md` |

## Upload build to VPS (live)

Deploy only when the changes are ready and committed. The script asks for confirmation before anything goes live.

Run from the repo root (`~/Desktop/Naimee/ReactNative/storeadmin`):

```sh
./deploy.sh client      # Admin panel
./deploy.sh clientweb   # Shop website
./deploy.sh server      # Server + pm2 restart
./deploy.sh all         # All three
```

### Same steps by hand

Server

```sh
cd ~/Desktop/Naimee/ReactNative/storeadmin/server && npm run build && scp -r dist root@72.61.226.71:/var/www/pos_billing_erp/server
```

Client (Admin panel)

```sh
cd ~/Desktop/Naimee/ReactNative/storeadmin/client && npm run build && scp -r dist root@72.61.226.71:/var/www/pos_billing_erp/client
```

Clientweb (Shop website)

```sh
cd ~/Desktop/Naimee/ReactNative/storeadmin/clientweb && npm run build && scp -r dist root@72.61.226.71:/var/www/pos_billing_erp/clientweb
```

Server restart (from the Mac, no need to ssh in)

```sh
ssh root@72.61.226.71 "pm2 restart pos_server"
```
