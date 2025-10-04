#!/bin/bash
# 项目配置 - 在不同项目中只需要修改这些变量

PROJECT_NAME="okx-dex"
REMOTE_HOST="11"
REMOTE_USER="root"
REMOTE_PATH="/root/okx/${PROJECT_NAME}"
LOCAL_PATH="./"

echo "开始部署项目: $PROJECT_NAME"
echo "目标服务器: $REMOTE_USER@$REMOTE_HOST:$REMOTE_PATH"

# 使用rsync同步文件到远程服务器，排除特定目录
echo "正在上传文件..."
rsync -avz --delete \
    --exclude '.idea' \
    --exclude '.git' \
    --exclude 'dist' \
    --exclude 'node_modules' \
    --exclude 'package-lock.json' \
    $LOCAL_PATH/ $REMOTE_USER@$REMOTE_HOST:$REMOTE_PATH/

# SSH连接到远程服务器执行命令
echo "正在执行远程命令..."
ssh $REMOTE_USER@$REMOTE_HOST << EOF
    cd $REMOTE_PATH


    # 停止并删除已存在的PM2进程
    pm2 stop $PROJECT_NAME || true
    pm2 delete $PROJECT_NAME || true

    # 安装依赖并构建
    npm install
    echo "正在安装依赖..."

    echo "正在构建项目..."
    npm run build

    # 启动新的PM2进程
    echo "正在启动服务..."
    pm2 start npm --name "$PROJECT_NAME" -- start


    # 显示PM2日志
    pm2 log $PROJECT_NAME
EOF

echo "部署完成！项目 $PROJECT_NAME 已成功部署到 $REMOTE_HOST" 