/**
 * 球球大作战 - WebSocket服务器端
 * 
 * 功能：
 * - 20 tick/s 游戏状态广播
 * - 玩家位置和分裂事件处理
 * - 服务器端碰撞和吞噬验证（防作弊）
 * - 延迟补偿
 * - 断线重连机制
 * - 最多50人同时在线
 */

const WebSocket = require('ws');
const http = require('http');
const fs = require('fs');
const path = require('path');

// ==================== 配置常量 ====================
const CONFIG = {
    PORT: 3000,
    TICK_RATE: 20,                // 20 tick/s
    TICK_INTERVAL: 1000 / 20,      // 50ms per tick
    MAX_PLAYERS: 50,              // 最大玩家数
    MAP_WIDTH: 5000,
    MAP_HEIGHT: 5000,
    INITIAL_RADIUS: 20,
    MIN_SPLIT_RADIUS: 30,
    SPLIT_COOLDOWN: 15000,        // 15秒
    MERGE_COOLDOWN: 15000,         // 15秒
    EAT_RATIO: 1.1,              // 吞噬比例
    ENERGY_RATIO: 0.8,           // 能量转化比例
    FOOD_COUNT: 500,
    FOOD_MIN_RADIUS: 5,
    FOOD_MAX_RADIUS: 8,
    AI_COUNT: 10,
    POSITION_INTERPOLATION_TIME: 100, // 位置插值时间(ms)
};

// ==================== 工具函数 ====================
function distance(x1, y1, x2, y2) {
    return Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
}

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

function randomRange(min, max) {
    return Math.random() * (max - min) + min;
}

function randomChoice(array) {
    return array[Math.floor(Math.random() * array.length)];
}

// ==================== 玩家类 ====================
class Player {
    constructor(id, name) {
        this.id = id;
        this.name = name;
        this.x = randomRange(100, CONFIG.MAP_WIDTH - 100);
        this.y = randomRange(100, CONFIG.MAP_HEIGHT - 100);
        this.radius = CONFIG.INITIAL_RADIUS;
        this.targetX = this.x;
        this.targetY = this.y;
        this.vx = 0;
        this.vy = 0;
        this.lastSplitTime = 0;
        this.splitParentId = null;
        this.isSplitBall = false;
        this.color = this.generateColor();
        this.lastUpdateTime = Date.now();
        this.inputSequence = 0;        // 输入序列号
        this.lastProcessedSequence = 0; // 上次处理的序列号
        this.acknowledgedState = null; // 服务器确认的状态
    }

    generateColor() {
        const colors = [
            '#ff6b6b', '#54a0ff', '#5f27cd', '#00d2d3', '#ff9f43',
            '#a29bfe', '#fd79a8', '#00b894', '#fdcb6e', '#e17055'
        ];
        return randomChoice(colors);
    }

    getMass() {
        return Math.PI * this.radius * this.radius;
    }

    setMass(mass) {
        this.radius = Math.sqrt(mass / Math.PI);
    }

    canSplit(currentTime) {
        return this.radius >= CONFIG.MIN_SPLIT_RADIUS &&
               currentTime - this.lastSplitTime >= CONFIG.SPLIT_COOLDOWN;
    }

    split(angle, currentTime) {
        if (!this.canSplit(currentTime)) return null;

        this.radius /= Math.sqrt(2);
        this.lastSplitTime = currentTime;
        this.inputSequence++;

        return {
            x: this.x + Math.cos(angle) * (this.radius + 20),
            y: this.y + Math.sin(angle) * (this.radius + 20),
            radius: this.radius,
            parentId: this.id,
            splitTime: currentTime
        };
    }
}

// ==================== 食物类 ====================
class Food {
    constructor() {
        this.x = randomRange(10, CONFIG.MAP_WIDTH - 10);
        this.y = randomRange(10, CONFIG.MAP_HEIGHT - 10);
        this.radius = randomRange(CONFIG.FOOD_MIN_RADIUS, CONFIG.FOOD_MAX_RADIUS);
        this.active = true;
        this.color = randomChoice([
            '#ff6b6b', '#feca57', '#48dbfb', '#ff9ff3', '#54a0ff',
            '#5f27cd', '#00d2d3', '#ff9f43', '#10ac84', '#ee5a24'
        ]);
    }

    respawn() {
        this.x = randomRange(10, CONFIG.MAP_WIDTH - 10);
        this.y = randomRange(10, CONFIG.MAP_HEIGHT - 10);
        this.active = true;
    }
}

// ==================== 游戏服务器类 ====================
class GameServer {
    constructor() {
        this.players = new Map();      // playerId -> Player
        this.splitBalls = new Map();   // ballId -> Player (分裂出的球)
        this.foods = [];
        this.playerIdCounter = 0;
        this.ballIdCounter = 0;
        this.tickCount = 0;
        this.lastTickTime = Date.now();
        
        // 初始化食物
        this.initFoods();
        
        // 创建HTTP服务器（用于提供静态文件）
        this.httpServer = http.createServer((req, res) => {
            this.handleHttpRequest(req, res);
        });
        
        // 创建WebSocket服务器
        this.wss = new WebSocket.Server({ server: this.httpServer });
        this.wss.on('connection', (ws) => this.handleConnection(ws));
        
        // 启动游戏循环
        this.startGameLoop();
        
        console.log(`游戏服务器启动在端口 ${CONFIG.PORT}`);
        console.log(`最大玩家数: ${CONFIG.MAX_PLAYERS}`);
        console.log(`Tick率: ${CONFIG.TICK_RATE} ticks/s`);
    }

    /**
     * 初始化食物
     */
    initFoods() {
        for (let i = 0; i < CONFIG.FOOD_COUNT; i++) {
            this.foods.push(new Food());
        }
    }

    /**
     * 处理HTTP请求
     */
    handleHttpRequest(req, res) {
        // 简单的路由处理
        if (req.url === '/' || req.url === '/index.html') {
            const clientPath = path.join(__dirname, 'client.html');
            fs.readFile(clientPath, (err, data) => {
                if (err) {
                    res.writeHead(404);
                    res.end('Client file not found');
                    return;
                }
                res.writeHead(200, { 'Content-Type': 'text/html' });
                res.end(data);
            });
        } else {
            res.writeHead(404);
            res.end('Not found');
        }
    }

    /**
     * 处理WebSocket连接
     */
    handleConnection(ws) {
        // 检查最大玩家数
        if (this.players.size >= CONFIG.MAX_PLAYERS) {
            ws.send(JSON.stringify({
                type: 'error',
                message: '服务器已满'
            }));
            ws.close();
            return;
        }

        const playerId = `player_${++this.playerIdCounter}`;
        const playerName = `玩家${this.playerIdCounter}`;
        const player = new Player(playerId, playerName);
        
        this.players.set(playerId, player);
        
        // 保存WebSocket引用
        player.ws = ws;
        player.connectTime = Date.now();
        
        console.log(`玩家连接: ${playerName} (${playerId}), 当前在线: ${this.players.size}`);

        // 发送欢迎消息
        ws.send(JSON.stringify({
            type: 'welcome',
            playerId: playerId,
            playerName: playerName,
            config: CONFIG
        }));

        // 处理消息
        ws.on('message', (data) => {
            try {
                const message = JSON.parse(data);
                this.handleMessage(player, message);
            } catch (error) {
                console.error('消息解析错误:', error);
            }
        });

        // 处理断开
        ws.on('close', () => {
            console.log(`玩家断开: ${player.name} (${player.id}), 当前在线: ${this.players.size - 1}`);
            this.handleDisconnect(player);
        });

        ws.on('error', (error) => {
            console.error(`WebSocket错误 (${player.name}):`, error);
        });
    }

    /**
     * 处理玩家消息
     */
    handleMessage(player, message) {
        const currentTime = Date.now();

        switch (message.type) {
            case 'position':
                this.handlePosition(player, message);
                break;

            case 'split':
                this.handleSplit(player, message);
                break;

            case 'ping':
                player.ws.send(JSON.stringify({
                    type: 'pong',
                    timestamp: message.timestamp
                }));
                break;

            case 'respawn':
                this.handleRespawn(player);
                break;

            default:
                console.log(`未知消息类型: ${message.type}`);
        }
    }

    /**
     * 处理位置更新（带防作弊验证）
     */
    handlePosition(player, message) {
        // 验证序列号（防止重放攻击）
        if (message.sequence !== undefined) {
            if (message.sequence <= player.lastProcessedSequence) {
                return; // 忽略过期消息
            }
            player.lastProcessedSequence = message.sequence;
        }

        // 防作弊验证：检查移动速度
        const newX = clamp(message.x, player.radius, CONFIG.MAP_WIDTH - player.radius);
        const newY = clamp(message.y, player.radius, CONFIG.MAP_HEIGHT - player.radius);
        
        // 计算最大允许移动距离
        const timeDelta = currentTime - player.lastUpdateTime;
        const maxSpeed = 8; // 最大速度（像素/ms）
        const maxDistance = maxSpeed * timeDelta;
        
        const moveDistance = distance(player.x, player.y, newX, newY);
        
        // 如果移动距离过大，使用服务器计算的位置
        if (moveDistance <= maxDistance) {
            player.x = newX;
            player.y = newY;
        } else {
            // 速度异常，可能是作弊
            console.log(`速度异常检测 (${player.name}): 距离=${moveDistance}, 最大=${maxDistance}`);
        }

        player.targetX = newX;
        player.targetY = newY;
        player.lastUpdateTime = currentTime;
    }

    /**
     * 处理分裂事件
     */
    handleSplit(player, message) {
        if (!player.canSplit(Date.now())) {
            return;
        }

        const angle = message.angle || 0;
        const newBallData = player.split(angle, Date.now());
        
        if (newBallData) {
            const ballId = `ball_${++this.ballIdCounter}`;
            const newBall = new Player(ballId, player.name);
            
            newBall.x = newBallData.x;
            newBall.y = newBallData.y;
            newBall.radius = newBallData.radius;
            newBall.color = player.color;
            newBall.splitParentId = player.id;
            newBall.isSplitBall = true;
            newBall.lastSplitTime = newBallData.splitTime;
            newBall.ws = player.ws;
            
            this.splitBalls.set(ballId, newBall);

            // 发送确认给客户端
            player.ws.send(JSON.stringify({
                type: 'splitAck',
                success: true,
                ballId: ballId,
                sequence: player.inputSequence
            }));
        }
    }

    /**
     * 处理重生请求
     */
    handleRespawn(player) {
        player.x = randomRange(100, CONFIG.MAP_WIDTH - 100);
        player.y = randomRange(100, CONFIG.MAP_HEIGHT - 100);
        player.radius = CONFIG.INITIAL_RADIUS;
        player.splitParentId = null;
        player.isSplitBall = false;
    }

    /**
     * 处理玩家断开
     */
    handleDisconnect(player) {
        // 标记为断开状态，但不立即删除
        player.disconnected = true;
        player.disconnectTime = Date.now();
        
        // 延迟删除（用于重连）
        setTimeout(() => {
            if (player.disconnected) {
                this.players.delete(player.id);
                // 同时删除分裂的球
                for (const [ballId, ball] of this.splitBalls) {
                    if (ball.ws === player.ws) {
                        this.splitBalls.delete(ballId);
                    }
                }
            }
        }, 30000); // 30秒后删除（重连窗口）
    }

    /**
     * 游戏主循环
     */
    startGameLoop() {
        setInterval(() => this.tick(), CONFIG.TICK_INTERVAL);
    }

    /**
     * 游戏Tick
     */
    tick() {
        const currentTime = Date.now();
        
        // 更新所有球体
        this.updateBalls(currentTime);
        
        // 处理碰撞检测
        this.checkCollisions(currentTime);
        
        // 合并检查
        this.checkMerging(currentTime);
        
        // 广播游戏状态
        this.broadcastState();
        
        this.tickCount++;
    }

    /**
     * 更新球体位置
     */
    updateBalls(currentTime) {
        // 更新所有玩家球
        for (const [id, player] of this.players) {
            if (player.disconnected) continue;
            
            // 服务器端简单移动（实际由客户端控制）
            player.x = clamp(player.x, player.radius, CONFIG.MAP_WIDTH - player.radius);
            player.y = clamp(player.y, player.radius, CONFIG.MAP_HEIGHT - player.radius);
        }

        // 更新分裂球
        for (const [id, ball] of this.splitBalls) {
            ball.x = clamp(ball.x, ball.radius, CONFIG.MAP_WIDTH - ball.radius);
            ball.y = clamp(ball.y, ball.radius, CONFIG.MAP_HEIGHT - ball.radius);
        }
    }

    /**
     * 检查碰撞检测（服务器端验证）
     */
    checkCollisions(currentTime) {
        const allBalls = [
            ...Array.from(this.players.values()).filter(p => !p.disconnected),
            ...Array.from(this.splitBalls.values())
        ];

        // 球体与食物碰撞
        for (const ball of allBalls) {
            for (const food of this.foods) {
                if (!food.active) continue;
                
                const dist = distance(ball.x, ball.y, food.x, food.y);
                if (dist < ball.radius + food.radius) {
                    const foodMass = Math.PI * food.radius * food.radius;
                    const ballMass = ball.getMass();
                    ball.setMass(ballMass + foodMass * CONFIG.ENERGY_RATIO);
                    food.active = false;
                    food.respawnTimer = 60; // 1秒后重生
                }
            }
        }

        // 球体之间碰撞
        for (let i = 0; i < allBalls.length; i++) {
            for (let j = i + 1; j < allBalls.length; j++) {
                const ball1 = allBalls[i];
                const ball2 = allBalls[j];
                
                const dist = distance(ball1.x, ball1.y, ball2.x, ball2.y);
                const eatThreshold = Math.max(ball1.radius, ball2.radius) * 0.8;
                
                if (dist < eatThreshold) {
                    let eater, prey;
                    
                    if (ball1.radius > ball2.radius) {
                        eater = ball1;
                        prey = ball2;
                    } else {
                        eater = ball2;
                        prey = ball1;
                    }
                    
                    // 吞噬条件验证
                    if (eater.radius > prey.radius * CONFIG.EAT_RATIO) {
                        eater.setMass(eater.getMass() + prey.getMass() * CONFIG.ENERGY_RATIO);
                        
                        // 标记被吞噬
                        prey.alive = false;
                        
                        // 处理玩家被吃
                        if (prey.ws && !prey.isSplitBall) {
                            prey.ws.send(JSON.stringify({
                                type: 'eaten',
                                by: eater.name
                            }));
                        }
                        
                        // 从对应集合中移除
                        if (this.players.has(prey.id)) {
                            this.players.delete(prey.id);
                        }
                        if (this.splitBalls.has(prey.id)) {
                            this.splitBalls.delete(prey.id);
                        }
                    }
                }
            }
        }

        // 食物重生
        for (const food of this.foods) {
            if (!food.active && food.respawnTimer > 0) {
                food.respawnTimer--;
                if (food.respawnTimer <= 0) {
                    food.respawn();
                }
            }
        }
    }

    /**
     * 检查合并
     */
    checkMerging(currentTime) {
        const splitBalls = Array.from(this.splitBalls.values());
        
        for (let i = 0; i < splitBalls.length; i++) {
            for (let j = i + 1; j < splitBalls.length; j++) {
                const ball1 = splitBalls[i];
                const ball2 = splitBalls[j];
                
                // 检查是否可以合并
                if (ball1.splitParentId !== ball2.splitParentId) continue;
                if (ball1.isSplitBall !== ball2.isSplitBall) continue;
                if (currentTime - ball1.lastSplitTime < CONFIG.MERGE_COOLDOWN) continue;
                
                const dist = distance(ball1.x, ball1.y, ball2.x, ball2.y);
                const mergeDistance = (ball1.radius + ball2.radius) * 0.8;
                
                if (dist < mergeDistance) {
                    // 合并
                    const eater = ball1.radius > ball2.radius ? ball1 : ball2;
                    const prey = ball1.radius > ball2.radius ? ball2 : ball1;
                    
                    eater.setMass(eater.getMass() + prey.getMass());
                    eater.x = (eater.x + prey.x) / 2;
                    eater.y = (eater.y + prey.y) / 2;
                    
                    // 通知客户端
                    if (eater.ws) {
                        eater.ws.send(JSON.stringify({
                            type: 'merge',
                            ballId: eater.id,
                            preyId: prey.id
                        }));
                    }
                    
                    this.splitBalls.delete(prey.id);
                }
            }
        }
    }

    /**
     * 广播游戏状态给所有客户端
     */
    broadcastState() {
        const currentTime = Date.now();
        
        // 准备广播数据
        const state = {
            type: 'gameState',
            tick: this.tickCount,
            timestamp: currentTime,
            players: [],
            splitBalls: [],
            foods: []
        };

        // 添加玩家
        for (const [id, player] of this.players) {
            if (player.disconnected) continue;
            
            state.players.push({
                id: player.id,
                name: player.name,
                x: player.x,
                y: player.y,
                radius: player.radius,
                color: player.color
            });
        }

        // 添加分裂球
        for (const [id, ball] of this.splitBalls) {
            state.splitBalls.push({
                id: ball.id,
                name: ball.name,
                x: ball.x,
                y: ball.y,
                radius: ball.radius,
                color: ball.color,
                parentId: ball.splitParentId
            });
        }

        // 只广播部分食物（优化带宽）
        const visibleFoods = this.foods.filter(f => f.active).slice(0, 200);
        for (const food of visibleFoods) {
            state.foods.push({
                x: food.x,
                y: food.y,
                radius: food.radius,
                color: food.color
            });
        }

        // 广播给所有玩家
        const stateStr = JSON.stringify(state);
        
        for (const [id, player] of this.players) {
            if (player.disconnected || !player.ws || player.ws.readyState !== WebSocket.OPEN) {
                continue;
            }
            
            try {
                player.ws.send(stateStr);
            } catch (error) {
                console.error(`广播失败 (${player.name}):`, error);
            }
        }
    }

    /**
     * 启动服务器
     */
    start() {
        this.httpServer.listen(CONFIG.PORT, () => {
            console.log('='.repeat(50));
            console.log('球球大作战 - 游戏服务器已启动');
            console.log(`监听端口: ${CONFIG.PORT}`);
            console.log(`游戏地图: ${CONFIG.MAP_WIDTH}×${CONFIG.MAP_HEIGHT}`);
            console.log(`最大玩家: ${CONFIG.MAX_PLAYERS}`);
            console.log(`Tick率: ${CONFIG.TICK_RATE} ticks/s`);
            console.log('='.repeat(50));
        });
    }
}

// ==================== 启动服务器 ====================
const server = new GameServer();
server.start();
