# 云端指令文档

本文档描述了嵌入式设备能够接收的云端指令。这些指令通过 JSON 格式发送。

## 消息路由规则

网关根据 JSON 消息中的字段进行路由：
- 包含 `action` 字段：路由至 **设备控制服务** (Device Control)
- 包含 `camera_command` 字段：路由至 **相机服务** (Camera)

**注意**：一条消息不能同时包含 `action` 和 `camera_command` 字段。

---

## 1. 设备控制指令 (Device Control)

用于控制车辆底盘运动。

### 指令列表

以下是支持的 `action` 值及其对应的功能：

| 指令 (action) | 功能描述 |
| :--- | :--- |
| `moveForward` | 控制车辆前进 |
| `moveBackward` | 控制车辆后退 |
| `turnLeft` | 控制车辆左转 |
| `turnRight` | 控制车辆右转 |
| `moveForwardAndTurnLeft` | 控制车辆向左前方移动 |
| `moveForwardAndTurnRight` | 控制车辆向右前方移动 |
| `moveBackwardAndTurnLeft` | 控制车辆向左后方移动 |
| `moveBackwardAndTurnRight` | 控制车辆向右后方移动 |
| `stopAll` | 停止所有动作 |

### 请求格式

```json
{
    "action": "moveForward"
}
```

### 响应格式

#### 成功响应

```json
{
    "status": "ok",
    "message": "moveForward executed"
}
```

#### 错误响应

```json
{
    "status": "error",
    "error_code": "INVALID_ACTION",
    "message": "Unknown action: someInvalidAction"
}
```

#### 常见错误代码

- `INVALID_JSON`: JSON 解析失败或缺少 `action` 字段
- `INVALID_ACTION`: 未知的 `action` 值

---

## 2. 相机控制指令 (Camera Control)

用于控制视频流的开启与停止。

### 指令列表

以下是支持的 `camera_command` 值及其对应的功能：

| 指令 (camera_command) | 功能描述 |
| :--- | :--- |
| `start_stream` | 请求开启视频流 |
| `stop_stream` | 请求停止视频流 |

### 请求格式

```json
{
    "camera_command": "start_stream"
}
```

### 响应格式

#### 成功响应

```json
{
    "status": "ok",
    "message": "start_stream_requested executed"
}
```

#### 错误响应

```json
{
    "status": "error",
    "error_code": "INVALID_COMMAND",
    "message": "Unknown camera_command: invalid_cmd"
}
```

#### 常见错误代码

- `INVALID_COMMAND`: 无效的命令字符串或缺少 `camera_command` 字段
- `CAMERA_NOT_AVAILABLE`: 相机实例不可用
- `STREAM_ALREADY_RUNNING`: 尝试启动已运行的流
- `STREAM_NOT_RUNNING`: 尝试停止未运行的流
- `INVALID_JSON`: JSON 解析失败或请求不是对象

---

## 3. 网关通用错误 (Gateway)

当网关无法处理消息或无法与下层服务通信时，会直接返回以下错误：

| 错误代码 (error_code) | 描述 |
| :--- | :--- |
| `INVALID_JSON` | 接收到的消息不是有效的 JSON 格式 |
| `UNKNOWN_MESSAGE_TYPE` | 消息不包含路由字段，或同时包含互斥字段 (`action` 和 `camera_command`) |
| `CONNECTION_ERROR` | 网关无法连接到下层服务 (Device Control 或 Camera) |
| `REQUEST_FAILED` | 向下层服务发送请求失败或超时 |
| `INVALID_RESPONSE` | 下层服务返回的响应不是有效的 JSON 格式 |
