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

// === 日志组件 (已修改：清除按钮移至顶部) ===
const LogPanel = memo(({ logs, onClear }) => {
  return (
    <div className="bg-slate-800/80 backdrop-blur-md rounded-xl border border-slate-700/50 flex flex-col h-[600px] lg:h-auto overflow-hidden shadow-xl">
      {/* 顶部 Header：包含标题和清除按钮 */}
      <div className="bg-slate-900/90 p-3 border-b border-slate-700/50 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Terminal className="w-4 h-4 text-emerald-400" />
          <span className="text-sm font-semibold text-slate-200 tracking-wide">SYSTEM LOG</span>
        </div>
        
        <button 
           onClick={onClear}
           className="text-[10px] px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-all active:scale-95 border border-slate-700 hover:border-slate-600"
         >
           清除日志
         </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3 font-mono text-xs scrollbar-thin scrollbar-thumb-slate-600">
        {logs.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-slate-600 gap-2 opacity-60">
            <Activity className="w-8 h-8" />
            <span className="italic">等待指令...</span>
          </div>
        )}
        {logs.map((log) => (
          <div key={log.id} className="animate-in slide-in-from-left-2 fade-in duration-300">
            <div className="flex items-center gap-2 mb-1 opacity-70">
              <span className="text-slate-400">[{log.time}]</span>
              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                log.type === 'TX' ? 'bg-blue-500/10 text-blue-400 border-blue-500/20' :
                log.type === 'RX' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' :
                log.type === 'SYS' ? 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20' :
                'bg-red-500/10 text-red-400 border-red-500/20'
              }`}>
                {log.type}
              </span>
            </div>
            <div className={`p-3 rounded-lg border-l-2 font-medium break-all whitespace-pre-wrap shadow-sm ${
              log.type === 'TX' ? 'bg-[#0f172a] text-slate-300 border-blue-500' : 
              log.type === 'RX' ? 'bg-[#0f172a] text-slate-300 border-emerald-500' :
              log.type === 'SYS' ? 'bg-[#0f172a] text-yellow-100/80 border-yellow-500' :
              'bg-red-950/30 text-red-200 border-red-500'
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

  // === 3D 按键样式定义 ===
  const getKeyClass = (key) => {
    const isPressed = pressedKeys.has(key);
    const base = "relative group flex flex-col items-center justify-center rounded-xl transition-all duration-75 select-none touch-manipulation border-b-4";
    
    if (isPressed) {
      return `${base} bg-blue-500 border-blue-700 translate-y-1 border-b-0 shadow-inner text-white`;
    }
    return `${base} bg-slate-700 border-slate-900 text-slate-400 hover:bg-slate-600 hover:-translate-y-0.5 hover:shadow-lg hover:text-white`;
  };

  // === 斜向按键样式定义 ===
  const getDiagonalKeyClass = (key1, key2) => {
    const isPressed = pressedKeys.has(key1) && pressedKeys.has(key2);
    const base = "flex items-center justify-center rounded-xl transition-all duration-75 border-b-4";
    
    if (isPressed) {
      return `${base} bg-blue-500 border-blue-700 translate-y-1 border-b-0 shadow-inner text-white`;
    }
    return `${base} bg-slate-800/50 border-slate-700/30 text-slate-600`;
  };

  const renderConnectionBadge = () => {
    if (connectionStatus === 'connected') {
      return (
        <div className="flex items-center gap-2 text-sm text-emerald-400 bg-emerald-950/40 px-3 py-1.5 rounded-full border border-emerald-500/20 shadow-[0_0_10px_rgba(16,185,129,0.2)]">
          <Wifi className="w-4 h-4" />
          <span className="font-medium">Connected</span>
        </div>
      );
    } else if (connectionStatus === 'connecting') {
      return (
        <div className="flex items-center gap-2 text-sm text-yellow-400 bg-yellow-950/40 px-3 py-1.5 rounded-full border border-yellow-500/20">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Connecting...</span>
        </div>
      );
    } else {
      return (
        <div className="flex items-center gap-2 text-sm text-slate-400 bg-slate-800/50 px-3 py-1.5 rounded-full border border-slate-600">
          <WifiOff className="w-4 h-4" />
          <span>Simulation Mode</span>
        </div>
      );
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans p-4 md:p-8 touch-manipulation selection:bg-blue-500/30">
      {/* 顶部栏 */}
      <header className="flex flex-col md:flex-row justify-between items-center mb-8 bg-slate-900/60 backdrop-blur-md p-4 rounded-2xl shadow-2xl border border-slate-800 gap-4 md:gap-0">
        <div className="flex items-center gap-4 w-full md:w-auto">
          <div className="p-2 bg-blue-500/10 rounded-lg border border-blue-500/20">
            <Activity className="text-blue-400 animate-pulse w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-wider text-white">FPVCAR CONTROLLER</h1>
            <p className="text-xs text-slate-500 font-mono tracking-widest uppercase">Websocket Interface</p>
          </div>
        </div>
        <div className="flex items-center gap-4 w-full md:w-auto justify-between md:justify-end">
          {renderConnectionBadge()}
          <button 
            onClick={() => setIsConfigOpen(!isConfigOpen)}
            className={`p-2.5 rounded-xl transition-all border ${isConfigOpen ? 'bg-slate-700 border-slate-500 text-white' : 'hover:bg-slate-800 border-transparent text-slate-400 hover:text-white'}`}
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* 配置面板 */}
      {isConfigOpen && (
        <div className="mb-6 bg-slate-800/90 backdrop-blur-xl p-6 rounded-2xl border border-slate-700 animate-in fade-in slide-in-from-top-4 shadow-2xl z-50">
          <h3 className="font-semibold mb-4 flex items-center gap-2 text-blue-400 border-b border-slate-700 pb-2">
            <Settings className="w-4 h-4" /> System Configuration
          </h3>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-xs text-slate-400 font-bold uppercase tracking-wider flex items-center gap-2">
                <Unplug className="w-3 h-3" /> WebSocket URL
              </label>
              <div className="flex gap-2">
                <input 
                  type="text" 
                  value={wsUrl}
                  onChange={(e) => setWsUrl(e.target.value)}
                  disabled={connectionStatus === 'connected' || connectionStatus === 'connecting'}
                  className="flex-1 bg-black/40 border border-slate-600 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-500 disabled:opacity-50 font-mono text-slate-200"
                />
                <button 
                  onClick={connectionStatus === 'connected' ? disconnectWebSocket : connectWebSocket}
                  className={`px-4 py-2 rounded-lg text-sm font-bold shadow-lg transition-all active:scale-95 ${
                    connectionStatus === 'connected' 
                    ? 'bg-red-500/10 text-red-400 border border-red-500/50 hover:bg-red-500/20' 
                    : 'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-900/20'
                  }`}
                >
                  {connectionStatus === 'connected' ? 'Disconnect' : 'Connect'}
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs text-slate-400 font-bold uppercase tracking-wider flex items-center gap-2">
                <Tv className="w-3 h-3" /> Video Source
              </label>
              <input 
                type="text" 
                value={videoSource}
                onChange={(e) => setVideoSource(e.target.value)}
                placeholder="http://..."
                className="w-full bg-black/40 border border-slate-600 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-emerald-500 font-mono text-slate-200 placeholder-slate-600"
              />
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* 左侧：主控区 */}
        <div className="lg:col-span-2 space-y-6">
          
          {/* 视频窗口 */}
          <div className="relative aspect-video bg-black rounded-2xl overflow-hidden border border-slate-800 shadow-2xl group select-none ring-1 ring-white/5">
            {isStreamOn ? (
              <>
                <iframe 
                  src={videoSource} 
                  className="w-full h-full border-0 object-cover pointer-events-none" 
                  allow="autoplay; fullscreen"
                />
                <div className="absolute top-4 left-4 flex items-center gap-2 pointer-events-none backdrop-blur-sm bg-black/30 px-3 py-1 rounded-full border border-white/10">
                  <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse shadow-[0_0_8px_rgba(239,68,68,0.8)]"></span>
                  <span className="text-xs font-mono font-bold text-white tracking-wider">LIVE</span>
                </div>
              </>
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-700 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-slate-900 to-black">
                <VideoOff className="w-16 h-16 mb-4 opacity-50" />
                <span className="font-mono text-sm tracking-[0.2em] opacity-50">NO SIGNAL</span>
              </div>
            )}
            
            <div className="absolute bottom-4 right-4 z-10">
               <button 
                onClick={toggleCamera}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm transition-all shadow-lg backdrop-blur-md active:scale-95 border ${
                  isStreamOn 
                    ? 'bg-red-500/80 hover:bg-red-600 border-red-400/50 text-white shadow-red-900/20' 
                    : 'bg-emerald-500/80 hover:bg-emerald-600 border-emerald-400/50 text-white shadow-emerald-900/20'
                }`}
              >
                {isStreamOn ? <><VideoOff className="w-4 h-4"/> Stop Feed</> : <><Video className="w-4 h-4"/> Start Feed</>}
              </button>
            </div>
          </div>

          {/* 仪表盘与控制器 */}
          <div className="bg-slate-800/50 backdrop-blur-sm p-8 rounded-2xl border border-slate-700/50 shadow-xl">
            <div className="flex flex-col md:flex-row justify-between items-center gap-10">
              
              {/* 方向键 */}
              <div className="grid grid-cols-3 gap-3 w-56 h-48">
                {/* 第一行：左上(W+A)，前(W)，右上(W+D) */}
                <div className={getDiagonalKeyClass('w', 'a')}>
                  <ArrowUpLeft className={`w-6 h-6 ${pressedKeys.has('w') && pressedKeys.has('a') ? 'opacity-100' : 'opacity-40'}`} />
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
                  <span className="text-[10px] font-bold opacity-60">W</span>
                </button>
                
                <div className={getDiagonalKeyClass('w', 'd')}>
                  <ArrowUpRight className={`w-6 h-6 ${pressedKeys.has('w') && pressedKeys.has('d') ? 'opacity-100' : 'opacity-40'}`} />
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
                  <span className="text-[10px] font-bold opacity-60">A</span>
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
                  <span className="text-[10px] font-bold opacity-60">S</span>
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
                  <span className="text-[10px] font-bold opacity-60">D</span>
                </button>
              </div>

              {/* 状态显示 */}
              <div className="flex-1 w-full space-y-4">
                <div className="bg-black/40 p-5 rounded-xl border border-slate-700/50 relative overflow-hidden backdrop-blur-md">
                  <div className="absolute top-0 right-0 p-2 opacity-10">
                    <Activity className="w-24 h-24" />
                  </div>
                  
                  <div className="relative z-10 space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-700/50 pb-3">
                      <span className="text-xs font-bold text-slate-500 uppercase tracking-widest">Action State</span>
                      <span className={`font-mono font-bold text-lg ${activeAction === 'stopAll' ? 'text-slate-400' : 'text-blue-400 shadow-[0_0_15px_rgba(96,165,250,0.3)]'}`}>
                        {activeAction}
                      </span>
                    </div>
                    
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-500 uppercase tracking-widest">Video Feed</span>
                      <div className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full ${isStreamOn ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'}`}></span>
                        <span className={`font-mono font-bold ${isStreamOn ? 'text-emerald-400' : 'text-red-400'}`}>
                          {isStreamOn ? 'ACTIVE' : 'OFFLINE'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
                
                <div className="text-xs text-slate-500 text-center font-mono">
                  Press [W/A/S/D] to control • [ESC] Emergency Stop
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