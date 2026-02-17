import asyncio
import websockets
import json
import ssl
import os

# ================= 配置区域 =================
# 1. SSL 证书路径 (请修改为你服务器上的实际路径)
# 通常 fullchain.pem 包含证书，privkey.pem 是私钥
CERT_FILE = "/root/cert/fullchain.pem" 
KEY_FILE  = "/root/cert/privkey.pem"

# 2. 安全鉴权 Token (密码)
# 任何连接者(无论是车还是前端)必须在URL后面带上 ?token=这个密码 才能连上
AUTH_TOKEN = "supernova2026_secret_key"

# 3. 监听端口
PORT = 8765
# ===========================================

# 全局变量：存储当前唯一的车和唯一的控制器
CAR_SOCKET = None
CONTROLLER_SOCKET = None

async def handler(websocket):
    global CAR_SOCKET, CONTROLLER_SOCKET
    
    # 获取请求路径，例如 "/controller?token=xxx"
    raw_path = websocket.request.path
    client_ip = websocket.remote_address[0]
    
    print(f"🔗 新连接请求来自: {client_ip} | 路径: {raw_path}")

    # --- 1. 安全鉴权 ---
    # 检查 URL 中是否包含正确的 token
    if f"token={AUTH_TOKEN}" not in raw_path:
        print(f"⛔ 鉴权失败: {client_ip} 尝试连接但密码错误。")
        await websocket.close(code=1008, reason="Invalid Token")
        return

    # 清洗路径，去掉参数，只保留 /car 或 /controller
    path = raw_path.split("?")[0]

    # --- 2. 路由分发 ---
    if path == "/car":
        await handle_car(websocket)
    elif path == "/controller":
        await handle_controller(websocket)
    else:
        print(f"❌ 未知路径: {path}")
        await websocket.close()

async def handle_car(websocket):
    global CAR_SOCKET
    # 如果已有车在线，踢掉旧的，保证只有一辆车在线
    if CAR_SOCKET:
        print("⚠️ 检测到新车上线，断开旧车连接...")
        try: await CAR_SOCKET.close()
        except: pass
    
    CAR_SOCKET = websocket
    print("🚗 [CAR] 小车已连接并就绪。")

    try:
        # 监听小车发来的消息 -> 转发给控制器
        async for message in websocket:
            # print(f"🚗->🎮: {message}") # 调试用
            if CONTROLLER_SOCKET:
                try:
                    await CONTROLLER_SOCKET.send(message)
                except:
                    pass # 发送失败通常由 controller 处理函数捕获
    except:
        pass
    finally:
        print("🚗 [CAR] 小车已断开连接。")
        if CAR_SOCKET == websocket:
            CAR_SOCKET = None

async def handle_controller(websocket):
    global CONTROLLER_SOCKET
    # 如果已有控制器在线，踢掉旧的
    if CONTROLLER_SOCKET:
        print("⚠️ 检测到新控制器，断开旧连接...")
        try: await CONTROLLER_SOCKET.close()
        except: pass

    CONTROLLER_SOCKET = websocket
    print("🎮 [CONTROLLER] 前端控制器已连接。")

    try:
        # 监听控制器的消息 -> 转发给小车
        async for message in websocket:
            # print(f"🎮->🚗: {message}")
            if CAR_SOCKET:
                try:
                    await CAR_SOCKET.send(message)
                except:
                    # 如果发送失败，说明车可能刚掉线
                    CAR_SOCKET = None
                    await send_system_error(websocket, "Error: Car connection lost.")
            else:
                # 车不在线，直接回复前端错误
                await send_system_error(websocket, "⚠️ Car is NOT connected (小车未连接)")
                
    except:
        pass
    finally:
        print("🎮 [CONTROLLER] 控制器已断开连接。")
        if CONTROLLER_SOCKET == websocket:
            CONTROLLER_SOCKET = None

async def send_system_error(ws, msg):
    """发送系统级错误消息给前端，前端会在日志显示红色警告"""
    try:
        error_json = json.dumps({"type": "SYS", "message": msg})
        await ws.send(error_json)
    except:
        pass

async def main():
    # 检查证书是否存在
    if not os.path.exists(CERT_FILE) or not os.path.exists(KEY_FILE):
        print(f"❌ 错误: 找不到 SSL 证书文件！\n请检查路径:\n{CERT_FILE}\n{KEY_FILE}")
        return

    # 配置 SSL 上下文
    ssl_context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ssl_context.load_cert_chain(CERT_FILE, KEY_FILE)

    print(f"🚀 安全 WebSocket 服务器 (WSS) 已启动")
    print(f"🌍 监听端口: {PORT}")
    print(f"🔑 鉴权 Token: {AUTH_TOKEN}")
    
    # 启动服务
    async with websockets.serve(handler, "0.0.0.0", PORT, ssl=ssl_context):
        await asyncio.Future()  # 永久运行

if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("\n🛑 服务器已停止。")