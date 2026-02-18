import React, { useState, useEffect, useRef, useCallback, memo } from 'react';
import { 
  ArrowUp, 
  ArrowDown, 
  ArrowLeft, 
  ArrowRight,
  ArrowUpLeft,
  ArrowUpRight,
  Video, 
  VideoOff, 
  Settings, 
  Activity, 
  Terminal,
  Wifi,
  WifiOff,
  Unplug,
  Loader2,
  Tv
} from 'lucide-react';

// === 日志组件 (样式升级：Dark Tech 风格) ===
const LogPanel = memo(({ logs, onClear }) => {
  return (
    <div className="bg-[#0B1120]/80 backdrop-blur-xl rounded-2xl border border-white/5 flex flex-col h-[600px] lg:h-auto overflow-hidden shadow-2xl shadow-black/50">
      {/* 顶部 Header */}
      <div className="bg-[#0F172A]/90 p-4 border-b border-white/5 flex items-center justify-between gap-2 backdrop-blur-md">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 bg-emerald-500/10 rounded-md border border-emerald-500/20">
            <Terminal className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <span className="text-xs font-bold text-slate-200 tracking-[0.2em] font-mono">SYSTEM_LOG</span>
        </div>
        
        <button 
           onClick={onClear}
           className="text-[10px] px-3 py-1.5 rounded-lg bg-slate-800/50 hover:bg-slate-700/80 text-slate-400 hover:text-white transition-all active:scale-95 border border-white/5 hover:border-white/10 font-medium tracking-wide"
         >
           CLEAR
         </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-2.5 font-mono text-xs scrollbar-thin scrollbar-track-transparent scrollbar-thumb-slate-700/50 hover:scrollbar-thumb-slate-600">
        {logs.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-slate-600 gap-3 opacity-40">
            <Activity className="w-10 h-10" />
            <span className="italic tracking-wider">AWAITING DATA STREAM...</span>
          </div>
        )}
        {logs.map((log) => (
          <div key={log.id} className="animate-in slide-in-from-left-2 fade-in duration-300 group">
            <div className="flex items-center gap-2 mb-1 opacity-60 group-hover:opacity-100 transition-opacity">
              <span className="text-slate-500 text-[10px] tracking-tight">[{log.time}]</span>
              <span className={`px-1.5 py-px rounded-[4px] text-[9px] font-bold border tracking-wider ${
                log.type === 'TX' ? 'bg-blue-500/10 text-blue-400 border-blue-500/20 shadow-[0_0_8px_rgba(59,130,246,0.1)]' :
                log.type === 'RX' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20 shadow-[0_0_8px_rgba(16,185,129,0.1)]' :
                log.type === 'SYS' ? 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20 shadow-[0_0_8px_rgba(234,179,8,0.1)]' :
                'bg-red-500/10 text-red-400 border-red-500/20 shadow-[0_0_8px_rgba(239,68,68,0.1)]'
              }`}>
                {log.type}
              </span>
            </div>
            <div className={`p-2.5 rounded-lg border-l-[3px] font-medium break-all whitespace-pre-wrap shadow-sm transition-colors ${
              log.type === 'TX' ? 'bg-blue-950/20 text-blue-100/90 border-blue-500/50 hover:bg-blue-900/20' : 
              log.type === 'RX' ? 'bg-emerald-950/20 text-emerald-100/90 border-emerald-500/50 hover:bg-emerald-900/20' :
              log.type === 'SYS' ? 'bg-yellow-950/20 text-yellow-100/90 border-yellow-500/50 hover:bg-yellow-900/20' :
              'bg-red-950/30 text-red-200 border-red-500/50 hover:bg-red-900/30'
            }`}>
              {log.message}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
});

export default function App() {
  // 状态管理
  const [logs, setLogs] = useState([]);
  const [isStreamOn, setIsStreamOn] = useState(false);
  const [pressedKeys, setPressedKeys] = useState(new Set());
  const keysRef = useRef(new Set()); // 用于实时逻辑控制，永远保持最新且无延迟
  
  // WebSocket 相关状态 (默认设为你的安全 WSS 地址)
  // websocket 地址设置位置
  const [wsUrl, setWsUrl] = useState('wss://elapstjtl.site:8765/controller?token=supernova2026_secret_key');
  const [connectionStatus, setConnectionStatus] = useState('disconnected');
  const wsRef = useRef(null);
  const shouldReconnectRef = useRef(false);
  const reconnectTimeoutRef = useRef(null);
  const heartbeatRef = useRef(null); // 心跳定时器
  const [videoSource, setVideoSource] = useState('https://elapstjtl.site:9443/index/api/webrtc?app=live&stream=test');

  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [activeAction, setActiveAction] = useState('stopAll');
  
  const lastActionRef = useRef('stopAll');

  const addLog = useCallback((type, message) => {
    const time = new Date().toLocaleTimeString('en-US', { hour12: false });
    const id = Date.now().toString(36) + Math.random().toString(36).substr(2);
    setLogs(prev => [{ id, type, message, time }, ...prev].slice(0, 50)); 
  }, []);

  const handleClearLogs = useCallback(() => {
    setLogs([]);
  }, []);

  // WebSocket 连接逻辑
  const connectWebSocket = useCallback(() => {
    // 清除可能存在的重连定时器
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    
    if (wsRef.current) wsRef.current.close();
    
    shouldReconnectRef.current = true; // 标记为应该重连

    if (!wsUrl.startsWith('ws://') && !wsUrl.startsWith('wss://')) {
      addLog('ERR', '地址必须以 ws:// 或 wss:// 开头');
      return;
    }

    setConnectionStatus('connecting');
    addLog('SYS', `尝试连接至 ${wsUrl}...`);

    try {
      const socket = new WebSocket(wsUrl);

      socket.onopen = () => {
        setConnectionStatus('connected');
        addLog('SYS', 'WebSocket 连接已建立');
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          // 如果是系统消息 (SYS)，单独处理
          if (data.type === 'SYS') {
             addLog('SYS', data.message);
          } else {
             addLog('RX', JSON.stringify(data));
          }
        } catch (e) {
          addLog('RX', event.data);
        }
      };

      socket.onerror = (error) => {
        addLog('ERR', 'WebSocket 错误');
        console.error('WebSocket Error:', error);
      };

      socket.onclose = (event) => {
        setConnectionStatus('disconnected');
        wsRef.current = null;
        
        if (shouldReconnectRef.current) {
          addLog('SYS', `连接断开 (Code: ${event.code})，3秒后尝试重连...`);
          reconnectTimeoutRef.current = setTimeout(() => {
            connectWebSocket();
          }, 3000);
        } else {
          addLog('SYS', `连接已断开 (Code: ${event.code})`);
        }
      };

      wsRef.current = socket;
    } catch (error) {
      setConnectionStatus('disconnected');
      addLog('ERR', `连接创建失败: ${error.message}`);
    }
  }, [wsUrl, addLog]);

  const disconnectWebSocket = useCallback(() => {
    shouldReconnectRef.current = false; // 用户主动断开，不重连
    
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    if (wsRef.current) {
      if (wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ action: 'stopAll' }));
      }
      wsRef.current.close();
    }
  }, []);

  useEffect(() => {
    return () => {
      shouldReconnectRef.current = false;
      if (wsRef.current) wsRef.current.close();
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
      if (heartbeatRef.current) clearInterval(heartbeatRef.current);
    };
  }, []);

  // 发送指令
  const sendCommand = useCallback((payload, isEmergency = false, silent = false) => {
    const message = JSON.stringify(payload);
    
    if (!isEmergency && !silent) {
      addLog('TX', message);
    }

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      try {
        wsRef.current.send(message);
      } catch (err) {
        addLog('ERR', `发送失败: ${err.message}`);
      }
      return;
    }

    // 模拟模式回显 (仅在断开连接时触发)
    if (connectionStatus !== 'connected' && !isEmergency && !silent) {
       setTimeout(() => {
         let responseMsg = "";
         if (payload.action) responseMsg = `[SIM] ${payload.action} executed`;
         if (payload.camera_command) responseMsg = `[SIM] ${payload.camera_command} executed`;
         addLog('RX', JSON.stringify({ status: "ok", message: responseMsg }));
       }, 50);
    }
  }, [connectionStatus, addLog]);

  // 安全机制（通过 ref 调用，无需依赖 sendCommand/addLog，监听器只注册一次）
  useEffect(() => {
    const handleSafetyStop = () => {
      if (lastActionRef.current !== 'stopAll') {
        sendCommandRef.current({ action: 'stopAll' }, true);
        lastActionRef.current = 'stopAll';
        setPressedKeys(new Set());
        keysRef.current.clear();
        if (heartbeatRef.current) {
          clearInterval(heartbeatRef.current);
          heartbeatRef.current = null;
        }
        setActiveAction('stopAll');
      }
    };
    window.addEventListener('beforeunload', handleSafetyStop);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') handleSafetyStop();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    const handleBlur = () => {
      if (keysRef.current.size > 0) {
        addLog('SYS', '窗口失焦 - 触发安全急停');
        handleSafetyStop();
      }
    };
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('beforeunload', handleSafetyStop);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleBlur);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // 计算动作
  const calculateAction = useCallback((keys) => {
    const w = keys.has('w') && !keys.has('s');
    const s = keys.has('s') && !keys.has('w');
    const a = keys.has('a') && !keys.has('d');
    const d = keys.has('d') && !keys.has('a');

    if (w && a) return 'moveForwardAndTurnLeft';
    if (w && d) return 'moveForwardAndTurnRight';
    if (s && a) return 'moveBackwardAndTurnLeft';
    if (s && d) return 'moveBackwardAndTurnRight';
    if (w) return 'moveForward';
    if (s) return 'moveBackward';
    if (a) return 'turnLeft';
    if (d) return 'turnRight';
    
    return 'stopAll';
  }, []);

  // 引用 sendCommand，确保 setInterval 总是能调用最新的函数
  const sendCommandRef = useRef(sendCommand);
  useEffect(() => {
    sendCommandRef.current = sendCommand;
  }, [sendCommand]);

  // 用于在事件处理中直接调用
  const processAction = useCallback(() => {
    // 1. 直接从 Ref 获取最新的 Set，无需等待 State 更新
    const currentKeys = keysRef.current;
    
    // 2. 计算动作
    const action = calculateAction(currentKeys);
    
    // 3. 立即发送 (跳过 React 渲染循环)
    // 只有当动作改变时才立即发送，或者如果需要通过心跳维持
    if (action !== lastActionRef.current) {
      sendCommandRef.current({ action: action });
      lastActionRef.current = action;
      setActiveAction(action); // 这会触发渲染，但指令已经发出去了
    }

    // 4. 管理心跳定时器
    // 如果有动作（非 stopAll），且定时器未启动，则启动定时器
    if (action !== 'stopAll' && !heartbeatRef.current) {
        // 设置 100ms 发送一次心跳 (10Hz)
        heartbeatRef.current = setInterval(() => {
            // 在定时器内部，重新获取当前应该执行的动作并发送
            const currentAction = calculateAction(keysRef.current);
            // 默认心跳不记录日志 (silent=true)
            sendCommandRef.current({ action: currentAction }, false, true);
        }, 100); 
    } 
    // 如果动作变成了 stopAll，清除定时器
    else if (action === 'stopAll' && heartbeatRef.current) {
        clearInterval(heartbeatRef.current);
        heartbeatRef.current = null;
    }
  }, [calculateAction]); // processAction 不再依赖 sendCommand，因为使用了 ref

  const handleKeyDown = useCallback((e) => {
    if (e.target.tagName === 'INPUT') return;
    if (e.repeat) return; 

    // ESC 急停
    if (e.key === 'Escape') {
      keysRef.current.clear();
      setPressedKeys(new Set());
      if (heartbeatRef.current) {
        clearInterval(heartbeatRef.current);
        heartbeatRef.current = null;
      }
      sendCommandRef.current({ action: 'stopAll' }, true);
      lastActionRef.current = 'stopAll';
      setActiveAction('stopAll');
      addLog('SYS', 'ESC 急停已触发');
      return;
    }

    const key = e.key.toLowerCase();
    if (['w', 'a', 's', 'd'].includes(key)) {
      // 1. 逻辑层：立即更新 Ref 并发送指令
      keysRef.current.add(key);
      processAction();

      // 2. UI 层：调度状态更新 (UI 延迟不影响控制)
      setPressedKeys(prev => {
        const newKeys = new Set(prev);
        newKeys.add(key);
        return newKeys;
      });
    }
  }, [processAction, addLog]);

  const handleKeyUp = useCallback((e) => {
    const key = e.key.toLowerCase();
    if (['w', 'a', 's', 'd'].includes(key)) {
      // 1. 逻辑层：立即更新 Ref 并发送指令
      keysRef.current.delete(key);
      processAction();

      // 2. UI 层
      setPressedKeys(prev => {
        const newKeys = new Set(prev);
        newKeys.delete(key);
        return newKeys;
      });
    }
  }, [processAction]);


  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [handleKeyDown, handleKeyUp]);

  const toggleCamera = () => {
    const newStatus = !isStreamOn;
    setIsStreamOn(newStatus);
    const cmd = newStatus ? 'start_stream' : 'stop_stream';
    sendCommand({ camera_command: cmd });
  };

  const handleManualBtnStart = (key) => handleKeyDown({ key, repeat: false, target: { tagName: 'BUTTON' } });
  const handleManualBtnStop = (key) => handleKeyUp({ key });

  // === 3D 按键样式定义 (Dark Tech 风格) ===
  const getKeyClass = (key) => {
    const isPressed = pressedKeys.has(key);
    const base = "relative group flex flex-col items-center justify-center rounded-2xl transition-all duration-100 select-none touch-manipulation border-b-[6px] active:border-b-0 active:translate-y-[6px]";
    
    if (isPressed) {
      return `${base} bg-blue-600 border-blue-800 translate-y-[6px] border-b-0 shadow-[0_0_20px_rgba(37,99,235,0.4)] text-white`;
    }
    return `${base} bg-[#1E293B] border-[#0F172A] text-slate-400 hover:bg-[#334155] hover:text-white hover:border-[#1E293B] hover:shadow-lg hover:shadow-blue-900/10`;
  };

  // === 斜向按键样式定义 ===
  const getDiagonalKeyClass = (key1, key2) => {
    const isPressed = pressedKeys.has(key1) && pressedKeys.has(key2);
    const base = "flex items-center justify-center rounded-2xl transition-all duration-150 border border-white/5";
    
    if (isPressed) {
      return `${base} bg-blue-500/20 border-blue-500/50 text-blue-400 shadow-[0_0_15px_rgba(59,130,246,0.2)] scale-105`;
    }
    return `${base} bg-[#1E293B]/50 text-slate-600`;
  };

  const renderConnectionBadge = () => {
    if (connectionStatus === 'connected') {
      return (
        <div className="flex items-center gap-2 text-xs font-bold text-emerald-400 bg-emerald-950/30 px-4 py-2 rounded-full border border-emerald-500/20 shadow-[0_0_15px_rgba(16,185,129,0.15)] backdrop-blur-sm">
          <Wifi className="w-3.5 h-3.5" />
          <span className="tracking-wider">CONNECTED</span>
        </div>
      );
    } else if (connectionStatus === 'connecting') {
      return (
        <div className="flex items-center gap-2 text-xs font-bold text-yellow-400 bg-yellow-950/30 px-4 py-2 rounded-full border border-yellow-500/20 backdrop-blur-sm">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          <span className="tracking-wider">CONNECTING</span>
        </div>
      );
    } else {
      return (
        <div className="flex items-center gap-2 text-xs font-bold text-slate-400 bg-slate-800/30 px-4 py-2 rounded-full border border-white/5 backdrop-blur-sm">
          <WifiOff className="w-3.5 h-3.5" />
          <span className="tracking-wider">OFFLINE</span>
        </div>
      );
    }
  };

  return (
    <div className="min-h-screen bg-[#020617] bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-[#1e293b] via-[#0f172a] to-black text-slate-200 font-sans p-4 md:p-8 touch-manipulation selection:bg-emerald-500/30 overflow-x-hidden">
      {/* 顶部栏 */}
      <header className="flex flex-col md:flex-row justify-between items-center mb-8 bg-[#0F172A]/60 backdrop-blur-xl p-4 rounded-3xl border border-white/5 shadow-2xl gap-4 md:gap-0 relative overflow-hidden">
        {/* 顶部光效装饰 */}
        <div className="absolute top-0 left-0 w-full h-[1px] bg-gradient-to-r from-transparent via-blue-500/50 to-transparent opacity-50"></div>

        <div className="flex items-center gap-5 w-full md:w-auto relative z-10">
          <div className="p-2.5 bg-blue-500/10 rounded-2xl border border-blue-500/20 shadow-[0_0_15px_rgba(59,130,246,0.15)]">
            <Activity className="text-blue-400 animate-pulse w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-black tracking-widest text-white uppercase font-mono">FPV<span className="text-blue-500">CAR</span></h1>
            <p className="text-[10px] text-slate-400 font-bold tracking-[0.3em] uppercase">Control Interface V2.0</p>
          </div>
        </div>
        <div className="flex items-center gap-4 w-full md:w-auto justify-between md:justify-end relative z-10">
          {renderConnectionBadge()}
          <button 
            onClick={() => setIsConfigOpen(!isConfigOpen)}
            className={`p-3 rounded-full transition-all border ${isConfigOpen ? 'bg-slate-700 border-slate-500 text-white shadow-[0_0_15px_rgba(255,255,255,0.1)]' : 'bg-slate-800/50 border-white/5 text-slate-400 hover:bg-slate-700 hover:text-white hover:border-white/20'}`}
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* 配置面板 */}
      {isConfigOpen && (
        <div className="mb-8 bg-[#0F172A]/90 backdrop-blur-2xl p-8 rounded-3xl border border-white/10 animate-in fade-in slide-in-from-top-4 shadow-2xl z-50 relative">
          <div className="absolute inset-0 bg-grid-white/[0.02] bg-[length:20px_20px] rounded-3xl pointer-events-none"></div>
          <h3 className="font-bold mb-6 flex items-center gap-3 text-blue-400 border-b border-white/5 pb-4 relative z-10">
            <Settings className="w-5 h-5" /> 
            <span className="tracking-widest uppercase text-sm">System Configuration</span>
          </h3>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 relative z-10">
            <div className="space-y-3">
              <label className="text-[10px] text-slate-500 font-bold uppercase tracking-widest flex items-center gap-2">
                <Unplug className="w-3 h-3" /> WebSocket Endpoint
              </label>
              <div className="flex gap-3">
                <input 
                  type="text" 
                  value={wsUrl}
                  onChange={(e) => setWsUrl(e.target.value)}
                  disabled={connectionStatus === 'connected' || connectionStatus === 'connecting'}
                  className="flex-1 bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/50 disabled:opacity-50 font-mono text-slate-300 transition-all placeholder-slate-700"
                />
                <button 
                  onClick={connectionStatus === 'connected' ? disconnectWebSocket : connectWebSocket}
                  className={`px-6 py-2 rounded-xl text-xs font-bold shadow-lg transition-all active:scale-95 uppercase tracking-wider ${
                    connectionStatus === 'connected' 
                    ? 'bg-red-500/10 text-red-400 border border-red-500/30 hover:bg-red-500/20 hover:shadow-[0_0_15px_rgba(239,68,68,0.2)]' 
                    : 'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-600/20 hover:shadow-[0_0_15px_rgba(37,99,235,0.4)]'
                  }`}
                >
                  {connectionStatus === 'connected' ? 'Disconnect' : 'Connect'}
                </button>
              </div>
            </div>

            <div className="space-y-3">
              <label className="text-[10px] text-slate-500 font-bold uppercase tracking-widest flex items-center gap-2">
                <Tv className="w-3 h-3" /> Video Stream URL
              </label>
              <input 
                type="text" 
                value={videoSource}
                onChange={(e) => setVideoSource(e.target.value)}
                placeholder="http://..."
                className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/50 font-mono text-slate-300 placeholder-slate-700 transition-all"
              />
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* 左侧：主控区 */}
        <div className="lg:col-span-2 space-y-8">
          
          {/* 视频窗口 */}
          <div className="relative aspect-video bg-black rounded-3xl overflow-hidden border border-white/10 shadow-[0_0_50px_rgba(0,0,0,0.5)] group select-none">
            {isStreamOn ? (
              <>
                <iframe 
                  src={videoSource} 
                  className="w-full h-full border-0 object-cover pointer-events-none opacity-90" 
                  allow="autoplay; fullscreen"
                />
                {/* HUD Overlay */}
                <div className="absolute inset-0 pointer-events-none bg-gradient-to-t from-black/60 via-transparent to-black/30"></div>
                <div className="absolute top-6 left-6 flex items-center gap-3 pointer-events-none backdrop-blur-md bg-black/40 px-4 py-1.5 rounded-full border border-white/10 shadow-lg">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500 shadow-[0_0_10px_#ef4444]"></span>
                  </span>
                  <span className="text-[10px] font-mono font-bold text-white tracking-[0.2em]">LIVE FEED</span>
                </div>
                
                {/* 装饰性 HUD 元素 */}
                <div className="absolute top-6 right-6 pointer-events-none opacity-50">
                   <div className="flex gap-1">
                      <div className="w-1 h-1 bg-white/50 rounded-full"></div>
                      <div className="w-1 h-1 bg-white/50 rounded-full"></div>
                      <div className="w-1 h-1 bg-white/50 rounded-full"></div>
                   </div>
                </div>
                <div className="absolute bottom-6 left-6 pointer-events-none opacity-50">
                   <div className="text-[8px] font-mono text-white/70">
                      CAM_01 // 1080P // 60FPS
                   </div>
                </div>
              </>
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-700 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-[#1e293b] to-[#020617]">
                <div className="relative">
                  <VideoOff className="w-20 h-20 mb-6 opacity-20" />
                  <div className="absolute inset-0 bg-blue-500/20 blur-3xl rounded-full opacity-20"></div>
                </div>
                <span className="font-mono text-xs tracking-[0.4em] opacity-40 text-blue-200">SIGNAL LOST</span>
              </div>
            )}
            
            <div className="absolute bottom-6 right-6 z-10">
               <button 
                onClick={toggleCamera}
                className={`flex items-center gap-2 px-6 py-3 rounded-2xl font-bold text-xs transition-all shadow-xl backdrop-blur-xl active:scale-95 border uppercase tracking-wider ${
                  isStreamOn 
                    ? 'bg-red-500/20 hover:bg-red-500/30 border-red-500/30 text-red-200 shadow-[0_0_20px_rgba(239,68,68,0.15)]' 
                    : 'bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-500/30 text-emerald-200 shadow-[0_0_20px_rgba(16,185,129,0.15)]'
                }`}
              >
                {isStreamOn ? <><VideoOff className="w-4 h-4"/> Stop Feed</> : <><Video className="w-4 h-4"/> Start Feed</>}
              </button>
            </div>
          </div>

          {/* 仪表盘与控制器 */}
          <div className="bg-[#0F172A]/50 backdrop-blur-xl p-8 rounded-3xl border border-white/5 shadow-2xl relative overflow-hidden">
             {/* 背景装饰 */}
             <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500/5 blur-[100px] rounded-full pointer-events-none"></div>

            <div className="flex flex-col md:flex-row justify-between items-center gap-12 relative z-10">
              
              {/* 方向键 */}
              <div className="grid grid-cols-3 gap-4 w-64 h-52">
                {/* 第一行：左上(W+A)，前(W)，右上(W+D) */}
                <div className={getDiagonalKeyClass('w', 'a')}>
                  <ArrowUpLeft className={`w-5 h-5 ${pressedKeys.has('w') && pressedKeys.has('a') ? 'opacity-100' : 'opacity-30'}`} />
                </div>
                
                <button 
                  onMouseDown={() => handleManualBtnStart('w')} 
                  onMouseUp={() => handleManualBtnStop('w')}
                  onMouseLeave={() => handleManualBtnStop('w')}
                  onTouchStart={(e) => { e.preventDefault(); handleManualBtnStart('w'); }}
                  onTouchEnd={(e) => { e.preventDefault(); handleManualBtnStop('w'); }}
                  className={getKeyClass('w')}
                >
                  <ArrowUp className="w-8 h-8 mb-1" />
                  <span className="text-[10px] font-bold opacity-50 font-mono">W</span>
                </button>
                
                <div className={getDiagonalKeyClass('w', 'd')}>
                  <ArrowUpRight className={`w-5 h-5 ${pressedKeys.has('w') && pressedKeys.has('d') ? 'opacity-100' : 'opacity-30'}`} />
                </div>

                {/* 第二行：左(A)，后(S)，右(D) */}
                <button 
                  onMouseDown={() => handleManualBtnStart('a')} 
                  onMouseUp={() => handleManualBtnStop('a')}
                  onMouseLeave={() => handleManualBtnStop('a')}
                  onTouchStart={(e) => { e.preventDefault(); handleManualBtnStart('a'); }}
                  onTouchEnd={(e) => { e.preventDefault(); handleManualBtnStop('a'); }}
                  className={getKeyClass('a')}
                >
                  <ArrowLeft className="w-8 h-8 mb-1" />
                  <span className="text-[10px] font-bold opacity-50 font-mono">A</span>
                </button>

                <button 
                  onMouseDown={() => handleManualBtnStart('s')} 
                  onMouseUp={() => handleManualBtnStop('s')}
                  onMouseLeave={() => handleManualBtnStop('s')}
                  onTouchStart={(e) => { e.preventDefault(); handleManualBtnStart('s'); }}
                  onTouchEnd={(e) => { e.preventDefault(); handleManualBtnStop('s'); }}
                  className={getKeyClass('s')}
                >
                  <ArrowDown className="w-8 h-8 mb-1" />
                  <span className="text-[10px] font-bold opacity-50 font-mono">S</span>
                </button>

                <button 
                  onMouseDown={() => handleManualBtnStart('d')} 
                  onMouseUp={() => handleManualBtnStop('d')}
                  onMouseLeave={() => handleManualBtnStop('d')}
                  onTouchStart={(e) => { e.preventDefault(); handleManualBtnStart('d'); }}
                  onTouchEnd={(e) => { e.preventDefault(); handleManualBtnStop('d'); }}
                  className={getKeyClass('d')}
                >
                  <ArrowRight className="w-8 h-8 mb-1" />
                  <span className="text-[10px] font-bold opacity-50 font-mono">D</span>
                </button>
              </div>

              {/* 状态显示 */}
              <div className="flex-1 w-full space-y-5">
                <div className="bg-black/40 p-6 rounded-2xl border border-white/5 relative overflow-hidden backdrop-blur-md group hover:border-white/10 transition-colors">
                  <div className="absolute top-0 right-0 p-4 opacity-[0.03] group-hover:opacity-[0.05] transition-opacity">
                    <Activity className="w-32 h-32" />
                  </div>
                  
                  <div className="relative z-10 space-y-5">
                    <div className="flex items-center justify-between border-b border-white/5 pb-4">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.2em]">Current Action</span>
                      <span className={`font-mono font-bold text-lg transition-all ${activeAction === 'stopAll' ? 'text-slate-500' : 'text-blue-400 drop-shadow-[0_0_10px_rgba(59,130,246,0.5)]'}`}>
                        {activeAction}
                      </span>
                    </div>
                    
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.2em]">System Status</span>
                      <div className="flex items-center gap-3">
                        <span className={`w-1.5 h-1.5 rounded-full ${isStreamOn ? 'bg-emerald-500 animate-pulse shadow-[0_0_8px_#10B981]' : 'bg-red-500 shadow-[0_0_8px_#ef4444]'}`}></span>
                        <span className={`font-mono font-bold text-sm ${isStreamOn ? 'text-emerald-400' : 'text-red-400'}`}>
                          {isStreamOn ? 'ONLINE' : 'STANDBY'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
                
                <div className="flex justify-center gap-4 text-[10px] text-slate-600 font-mono uppercase tracking-wider">
                  <span className="flex items-center gap-1"><span className="w-1 h-1 bg-slate-600 rounded-full"></span>WASD Control</span>
                  <span className="flex items-center gap-1"><span className="w-1 h-1 bg-red-900/50 rounded-full"></span>ESC Emergency</span>
                </div>
              </div>

            </div>
          </div>
        </div>

        {/* 右侧：日志 */}
        <LogPanel logs={logs} onClear={handleClearLogs} />
      </div>
    </div>
  );
}