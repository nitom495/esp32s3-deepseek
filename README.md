# AISoundDia 公式渲染服务

ESP32 流式显示 DeepSeek 回复的正文，回复结束后把完整公式逐个发给这个服务。服务用 MathJax 排版，把公式转成 1 位单色位图。固件将位图放回该公式在聊天记录中的位置。行内公式也单独成块显示。

## 启动服务

安装 Node.js 22 或更高版本。在本目录运行以下命令。

~~~sh
npm ci
npm test
npm start
~~~

服务默认监听 `0.0.0.0:8787`，也可配置 `HOST` 和 `PORT`。公式中 `\text{…}` 的中文依赖服务端字体，可安装 Noto Sans CJK。

Dockerfile 已包含依赖和中文字体。容器内服务监听 8787 端口。部署到云主机时，可把容器放在 HTTPS 反向代理后，再使用公网域名的 `/render` 地址。

在服务主机打开 [健康检查](http://127.0.0.1:8787/health)。成功时会返回 `ok`。

## 配置 ESP32

在 Arduino IDE 以 `Minimal SPIFFS` 分区上传 `sketch_dec5a`。串口监视器使用 `115200`，行尾选择换行。将下面的 IP 替换成 ESP32 能访问的服务地址。

~~~text
/formula http://192.168.1.20:8787/render
~~~

局域网测试时，电脑和 ESP32 应在可互访的网络上。云端服务可用 `https://formula.example.com/render` 这类地址，ESP32 用内置根证书验证 HTTPS。输入 `/formula` 可查看已保存的地址。服务恢复后用 `/formularetry` 重试失败的公式。

## 接口

`POST /render` 的正文是 UTF-8 LaTeX，去掉最外层的数学分隔符，最长 3072 字节。成功响应是一个二进制位图。

- 前 4 字节是 ASCII `FM01`。
- 接着是小端序的 16 位宽和高，最大为 `148 × 206`。
- 之后紧跟位图行，MSB 在左，步长为 `ceil(width / 8)` 字节。

公式服务只接收公式文本。DeepSeek API 密钥、麦克风录音和对话请求由固件走原有接口。

## 部署到 Render

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https%3A%2F%2Fgithub.com%2Fnitom495%2Fesp32s3-deepseek)

部署配置会创建一个免费 Docker Web Service。服务上线后，访问 Render 提供的域名下的 `/health`。看到 `ok` 后，在 ESP32 串口发送 `/formula https://你的服务.onrender.com/render` 保存地址。

免费实例闲置 15 分钟后会休眠。恢复使用前，可以先用手机打开 `/health`，等它返回 `ok` 再让 ESP32 请求公式。
