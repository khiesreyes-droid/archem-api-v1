#!/bin/bash

set -f

echo "Deploy project on $PROD_DEPLOY_SERVER"
ssh ubuntu@$PROD_DEPLOY_SERVER "sudo pm2 stop archemapi && cd /local/archemapi && sudo git pull origin master && sudo pm2 start ecosystem.config.js"