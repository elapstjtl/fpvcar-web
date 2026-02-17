import asyncio
import websockets
import json
import ssl
import time

# ================= 配置区域 =================
# 注意：
# 1. 必须使用 wss:// (安全连接)
# 2. 必须使用域名 (SSL证书绑定了域名)
# 3. 必须带上 token
# 4. 路径必须是 /car
SERVER_URI = "wss://elapstjtl.site:8765/car?token=supernova2026_secret_key"
# ===========================================

async def car_simulator():
    # 创建默认的 SSL 上下文 (用于信任服务器的证书)
    ssl_context = ssl.create_default_context()
    
    print(f"🚗 正在连接服务器: {SERVER_URI} ...")
    
    while True:
        try:
            async with websockets.connect(SERVER_URI, ssl=ssl_context) as websocket:
                print("✅ [成功] 已连接到服务器！等待指令...")
                
                # 保持连接并处理消息
                while True:
                    try:
                        # 等待接收消息
                        message = await websocket.recv()
                        print(f"📥 收到指令: {message}")

                        # 解析指令
                        data = json.loads(message)
                        action = data.get('action')
                        camera_cmd = data.get('camera_command')
                        
                        # --- 模拟硬件执行逻辑 ---
                        response = {}
                        
                        if action:
                            if action == "stopAll":
                                print("🛑 执行: 紧急停车")
                            else:
                                print(f"👉 执行动作: {action}")
                            
                            # 模拟回传状态 (React 前端会显示在日志里)
                            response = {
                                "status": "ok", 
                                "message": f"[RealCar] Executed: {action}",
                                "voltage": "12.6V" # 模拟回传电压
                            }
                        
                        elif camera_cmd:
                            print(f"📷 相机控制: {camera_cmd}")
                            response = {
                                "status": "ok", 
                                "message": f"[RealCar] Camera: {camera_cmd}"
                            }

                        # 发送回执
                        if response:
                            await websocket.send(json.dumps(response))
                            # print(f"📤 发送回执")

                    except json.JSONDecodeError:
                        print("⚠️ 收到非 JSON 格式消息")
                    except websockets.exceptions.ConnectionClosed:
                        print("❌ 连接断开")
                        break
                        
        except Exception as e:
            print(f"❌ 连接失败/断开: {e}")
            print("⏳ 3秒后重试...")
            time.sleep(3)

if __name__ == "__main__":
    try:
        asyncio.run(car_simulator())
    except KeyboardInterrupt:
        print("\n🛑 模拟器已退出")