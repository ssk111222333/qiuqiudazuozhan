# 球球大作战 - 多人在线版

一个基于WebSocket的实时多人在线游戏，使用Node.js和HTML5 Canvas开发。

## 功能特性

### 🎮 核心功能
- **实时多人游戏**：支持最多50名玩家同时在线
- **20 Tick/秒**：服务器以固定频率广播游戏状态
- **WebSocket通信**：低延迟的实时数据传输
- **防作弊验证**：服务器端碰撞和吞噬逻辑验证

### 🛡️ 网络特性
- **延迟补偿**：客户端预测 + 服务器校正
- **断线重连**：自动重连机制（最多10次尝试）
- **序列号验证**：防止重放攻击
- **平滑插值**：其他玩家位置的平滑显示

### 🎯 游戏机制
- **碰撞检测**：圆与圆碰撞检测
- **吞噬规则**：大球吃小球（1.1倍规则）
- **分裂系统**：空格键分裂
- **合并系统**：15秒后自动合并

## 项目结构

```
multiplayer/
├── package.json          # 项目配置文件
├── server.js            # 服务器端代码
├── client.html          # 客户端游戏代码
└── README.md            # 使用说明
```

## 快速开始

### 1. 安装依赖

```bash
cd multiplayer
npm install
```

### 2. 启动服务器

```bash
npm start
# 或
node server.js
```

服务器将启动在 `http://localhost:3000`

### 3. 访问游戏

在浏览器中打开：
```
http://localhost:3000
```

## 操作说明

| 操作 | 按键 | 说明 |
|------|------|------|
| 移动 | 鼠标 | 球体向鼠标方向移动 |
| 分裂 | 空格 | 分裂成两个小球 |
| 缩放 | 滚轮 | 调整视角缩放 |

## 网络架构

### 服务器端 (server.js)

```javascript
// 主要功能：
// 1. WebSocket服务器管理
// 2. 20 tick/s 游戏状态广播
// 3. 玩家位置和分裂事件处理
// 4. 服务器端碰撞和吞噬验证
// 5. 断线重连管理
```

**核心类**：
- `GameServer`：游戏服务器主类
- `Player`：玩家类
- `Food`：食物类

**配置常量**：
```javascript
{
    PORT: 3000,              // 服务器端口
    TICK_RATE: 20,           // 20 tick/s
    MAX_PLAYERS: 50,         // 最大玩家数
    MAP_WIDTH: 5000,         // 地图宽度
    MAP_HEIGHT: 5000,        // 地图高度
    EAT_RATIO: 1.1,          // 吞噬比例
    SPLIT_COOLDOWN: 15000,   // 分裂冷却（15秒）
    MERGE_COOLDOWN: 15000    // 合并冷却（15秒）
}
```

### 客户端 (client.html)

```javascript
// 主要功能：
// 1. WebSocket连接管理
// 2. 延迟补偿
// 3. 客户端预测
// 4. 位置插值
// 5. 断线重连
```

**核心类**：
- `NetworkClient`：网络通信类
- `Game`：游戏主类

## 通信协议

### 客户端 → 服务器

#### 位置更新
```javascript
{
    type: 'position',
    x: 2500,           // 目标x坐标
    y: 3000,           // 目标y坐标
    sequence: 123,      // 序列号
    timestamp: 1234567890  // 时间戳
}
```

#### 分裂请求
```javascript
{
    type: 'split',
    angle: 1.57        // 分裂角度（弧度）
}
```

#### Ping
```javascript
{
    type: 'ping',
    timestamp: 1234567890
}
```

### 服务器 → 客户端

#### 欢迎消息
```javascript
{
    type: 'welcome',
    playerId: 'player_1',
    playerName: '玩家1',
    config: { /* 服务器配置 */ }
}
```

#### 游戏状态（20 tick/s）
```javascript
{
    type: 'gameState',
    tick: 1234,
    timestamp: 1234567890,
    players: [
        {
            id: 'player_1',
            name: '玩家1',
            x: 2500,
            y: 3000,
            radius: 30,
            color: '#ff6b6b'
        }
    ],
    splitBalls: [ /* 分裂球 */ ],
    foods: [ /* 食物 */ ]
}
```

#### 分裂确认
```javascript
{
    type: 'splitAck',
    success: true,
    ballId: 'ball_1',
    sequence: 123
}
```

#### 被吃通知
```javascript
{
    type: 'eaten',
    by: '玩家2'
}
```

## 延迟补偿机制

### 原理
```
1. 客户端发送位置 + 序列号 + 时间戳
2. 服务器处理并广播（带服务器时间戳）
3. 客户端收到后计算延迟
4. 客户端插值到服务器确认的位置
```

### 实现
```javascript
// 延迟计算
const latency = (receiveTime - serverTime) / 2;

// 位置插值
player.x += (serverX - player.x) * 0.3;
player.y += (serverY - player.y) * 0.3;
```

## 防作弊机制

### 1. 速度验证
```javascript
const maxDistance = maxSpeed * timeDelta;
if (moveDistance > maxDistance) {
    // 使用服务器计算的位置
    // 记录异常日志
}
```

### 2. 序列号验证
```javascript
if (message.sequence <= player.lastProcessedSequence) {
    return; // 忽略过期消息
}
```

### 3. 服务器端验证
```javascript
// 所有碰撞和吞噬逻辑在服务器端验证
if (eater.radius > prey.radius * CONFIG.EAT_RATIO) {
    eater.setMass(eater.getMass() + prey.getMass() * 0.8);
    prey.alive = false;
}
```

## 断线重连机制

### 客户端
```javascript
reconnectAttempts = 0;
maxReconnectAttempts = 10;

scheduleReconnect() {
    const delay = 1000 * Math.pow(2, this.reconnectAttempts);
    setTimeout(() => {
        if (!this.connected) {
            this.connect();
        }
    }, delay);
}
```

### 服务器端
```javascript
handleDisconnect(player) {
    player.disconnected = true;
    player.disconnectTime = Date.now();
    
    // 30秒后删除（重连窗口）
    setTimeout(() => {
        if (player.disconnected) {
            this.players.delete(player.id);
        }
    }, 30000);
}
```

## 性能优化

### 服务器端
- 只广播可见食物（200个）
- 使用Map存储玩家（O(1)查询）
- 20 tick/s固定频率

### 客户端
- requestAnimationFrame渲染
- 位置插值避免抖动
- 按需更新UI

## 技术栈

- **服务器**：Node.js + ws
- **客户端**：HTML5 Canvas + 原生JavaScript
- **协议**：WebSocket + JSON

## 扩展建议

### 1. 添加AI敌人
```javascript
// 在服务器端添加AI玩家
class AIPlayer extends Player {
    think(allBalls) {
        // AI决策逻辑
    }
}
```

### 2. 添加排行榜
```javascript
// 服务器维护排行榜
const leaderboard = [];
leaderboard.sort((a, b) => b.score - a.score);
```

### 3. 添加房间系统
```javascript
// 支持创建和加入房间
{ type: 'createRoom' }
{ type: 'joinRoom', roomId: 'xxx' }
```

### 4. 添加好友系统
```javascript
// 好友列表和私聊
{ type: 'addFriend', playerId: 'xxx' }
{ type: 'privateMessage', to: 'xxx', message: 'Hello' }
```

## 常见问题

### Q: 无法连接服务器？
A: 检查Node.js是否安装，检查端口3000是否被占用

### Q: 延迟太高？
A: 尽量选择物理距离近的服务器，检查网络状况

### Q: 玩家移动卡顿？
A: 这是正常的延迟补偿效果，服务器会校正位置

### Q: 如何增加更多玩家？
A: 修改 `MAX_PLAYERS` 配置（需要更高配置服务器）

## 许可证

MIT License

## 作者

球球大作战开发团队

---

🎮 祝游戏愉快！
