// ==================== 游戏配置常量 ====================
const CONFIG = {
    MAP_WIDTH: 6000,
    MAP_HEIGHT: 6000,
    INITIAL_RADIUS: 20,
    INITIAL_MASS: 10,
    FOOD_COUNT_MIN: 200,
    FOOD_COUNT_MAX: 300,
    FOOD_COUNT_TARGET: 250,
    FOOD_MIN_RADIUS: 3,
    FOOD_MAX_RADIUS: 7,
    FOOD_MASS: 1,
    AI_COUNT: 15,
    AI_AGGRESSIVE: 3,
    AI_NORMAL: 7,
    AI_CONSERVATIVE: 5,
    AI_MIN_RADIUS: 15,
    AI_MAX_RADIUS: 40,
    MERGE_TIME: 20000,
    SPLIT_COOLDOWN: 12000,
    MIN_SPLIT_RADIUS: 30,
    MAX_BALLS: 16,
    MAX_ZOOM: 2,
    MIN_ZOOM: 0.3,
    CAMERA_SMOOTH: 0.08,
    BASE_SPEED_COEFFICIENT: 8,
    BOOST_MULTIPLIER: 1.5,
    EAT_THRESHOLD: 1.15,
};

// ==================== 颜色配置 ====================
const COLORS = {
    PLAYER: '#ff6b6b',
    FOOD: [
        '#ff6b6b', '#feca57', '#48dbfb', '#ff9ff3', '#54a0ff',
        '#5f27cd', '#00d2d3', '#ff9f43', '#10ac84', '#ee5a24'
    ],
    AI: [
        '#a29bfe', '#fd79a8', '#00b894', '#e17055', '#74b9ff',
        '#fdcb6e', '#6c5ce7', '#e84393', '#00cec9', '#fab1a0'
    ],
    BACKGROUND: '#1a1a2e',
    GRID: '#252540',
    BORDER: '#ff4757',
};

// ==================== 工具函数 ====================

function distance(x1, y1, x2, y2) {
    return Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
}

function randomRange(min, max) {
    return Math.random() * (max - min) + min;
}

function randomChoice(array) {
    return array[Math.floor(Math.random() * array.length)];
}

function massToRadius(mass) {
    return Math.sqrt(mass) * 4;
}

function radiusToMass(radius) {
    return (radius / 4) ** 2;
}

function getSpeedByRadius(radius) {
    return CONFIG.BASE_SPEED_COEFFICIENT / Math.pow(radius, 0.45);
}

function getSpeedByMass(mass) {
    const radius = massToRadius(mass);
    return getSpeedByRadius(radius);
}

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

// ==================== 球体类 ====================
class Ball {
    constructor(x, y, mass, color, name) {
        this.x = x;
        this.y = y;
        this.mass = mass;
        this.radius = massToRadius(mass);
        this.color = color;
        this.name = name;
        this.vx = 0;
        this.vy = 0;
        this.splitTime = 0;
        this.parent = null;
        this.isPlayer = false;
        this.isAI = false;
    }

    update() {
        this.radius = massToRadius(this.mass);
        this.x += this.vx;
        this.y += this.vy;
        this.x = clamp(this.x, this.radius, CONFIG.MAP_WIDTH - this.radius);
        this.y = clamp(this.y, this.radius, CONFIG.MAP_HEIGHT - this.radius);
    }

    setVelocity(vx, vy) {
        this.vx = vx;
        this.vy = vy;
    }

    moveTo(targetX, targetY, boosted = false) {
        const dx = targetX - this.x;
        const dy = targetY - this.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist > 0) {
            const speed = getSpeedByMass(this.mass) * (boosted ? CONFIG.BOOST_MULTIPLIER : 1);
            this.vx = (dx / dist) * speed;
            this.vy = (dy / dist) * speed;
        }
    }

    stop() {
        this.vx = 0;
        this.vy = 0;
    }

    canMerge(other) {
        if (!this.parent || !other.parent) return false;
        if (this.parent !== other.parent) return false;
        if (this === other) return false;
        if (Date.now() - this.splitTime < CONFIG.MERGE_TIME) return false;
        return true;
    }

    merge(other) {
        this.mass += other.mass;
        this.x = (this.x + other.x) / 2;
        this.y = (this.y + other.y) / 2;
    }
}

// ==================== 玩家类 ====================
class Player extends Ball {
    constructor(x, y) {
        super(x, y, CONFIG.INITIAL_MASS, COLORS.PLAYER, '玩家');
        this.isPlayer = true;
        this.splitCount = 0;
    }
}

// ==================== AI类 ====================
class AI extends Ball {
    constructor(x, y, name, type = 'normal') {
        const mass = radiusToMass(randomRange(CONFIG.AI_MIN_RADIUS, CONFIG.AI_MAX_RADIUS));
        super(x, y, mass, randomChoice(COLORS.AI), name);
        this.isAI = true;
        this.type = type;
        this.targetX = x;
        this.targetY = y;
        this.state = 'wander';
        this.stateTimer = 0;
        this.foodTarget = null;
        this.splitCount = 0;

        this.setupBehaviorParameters();
    }

    setupBehaviorParameters() {
        switch (this.type) {
            case 'aggressive':
                this.aggressionLevel = 0.9;
                this.huntRange = this.radius * 12;
                this.safeDistance = this.radius * 6;
                this.foodInterest = 0.3;
                break;
            case 'conservative':
                this.aggressionLevel = 0.3;
                this.huntRange = this.radius * 6;
                this.safeDistance = this.radius * 10;
                this.foodInterest = 0.9;
                break;
            default:
                this.aggressionLevel = 0.6;
                this.huntRange = this.radius * 8;
                this.safeDistance = this.radius * 8;
                this.foodInterest = 0.6;
        }
    }

    think(allBalls, foods) {
        this.stateTimer++;

        const threats = allBalls.filter(ball => {
            if (ball === this) return false;
            if (ball.mass > this.mass * 1.1) {
                const dist = distance(this.x, this.y, ball.x, ball.y);
                return dist < this.safeDistance;
            }
            return false;
        });

        const preys = allBalls.filter(ball => {
            if (ball === this) return false;
            if (ball.mass < this.mass * 0.85) {
                const dist = distance(this.x, this.y, ball.x, ball.y);
                return dist < this.huntRange;
            }
            return false;
        });

        if (threats.length > 0) {
            const threat = threats.reduce((a, b) =>
                distance(this.x, this.y, a.x, a.y) < distance(this.x, this.y, b.x, b.y) ? a : b
            );
            const dx = this.x - threat.x;
            const dy = this.y - threat.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            this.targetX = this.x + dx / dist * 500;
            this.targetY = this.y + dy / dist * 500;
            this.state = 'flee';
        } else if (preys.length > 0 && Math.random() < this.aggressionLevel) {
            const prey = preys.reduce((a, b) =>
                distance(this.x, this.y, a.x, a.y) < distance(this.x, this.y, b.x, b.y) ? a : b
            );
            this.targetX = prey.x;
            this.targetY = prey.y;
            this.state = 'hunt';
        } else if (this.foodTarget && foods.includes(this.foodTarget) && Math.random() < this.foodInterest) {
            this.targetX = this.foodTarget.x;
            this.targetY = this.foodTarget.y;
            this.state = 'eat';
        } else {
            this.foodTarget = randomChoice(foods);
            this.targetX = this.foodTarget.x + randomRange(-200, 200);
            this.targetY = this.foodTarget.y + randomRange(-200, 200);
            this.state = 'wander';
        }

        if (this.targetX < this.radius) this.targetX = this.radius;
        if (this.targetX > CONFIG.MAP_WIDTH - this.radius) this.targetX = CONFIG.MAP_WIDTH - this.radius;
        if (this.targetY < this.radius) this.targetY = this.radius;
        if (this.targetY > CONFIG.MAP_HEIGHT - this.radius) this.targetY = CONFIG.MAP_HEIGHT - this.radius;

        if (this.stateTimer > 60) {
            this.stateTimer = 0;
        }
    }
}

// ==================== 食物类 ====================
class Food {
    constructor() {
        this.x = randomRange(50, CONFIG.MAP_WIDTH - 50);
        this.y = randomRange(50, CONFIG.MAP_HEIGHT - 50);
        this.radius = randomRange(CONFIG.FOOD_MIN_RADIUS, CONFIG.FOOD_MAX_RADIUS);
        this.mass = CONFIG.FOOD_MASS;
        this.color = randomChoice(COLORS.FOOD);
        this.respawnTimer = 0;
        this.active = true;
        this.pulsePhase = Math.random() * Math.PI * 2;
    }

    respawn() {
        const gridSize = 100;
        const gridX = Math.floor(Math.random() * (CONFIG.MAP_WIDTH / gridSize));
        const gridY = Math.floor(Math.random() * (CONFIG.MAP_HEIGHT / gridSize));
        this.x = gridX * gridSize + randomRange(20, gridSize - 20);
        this.y = gridY * gridSize + randomRange(20, gridSize - 20);
        this.radius = randomRange(CONFIG.FOOD_MIN_RADIUS, CONFIG.FOOD_MAX_RADIUS);
        this.color = randomChoice(COLORS.FOOD);
        this.active = true;
    }

    update() {
        this.pulsePhase += 0.05;
    }
}

// ==================== 相机类 ====================
class Camera {
    constructor() {
        this.x = 0;
        this.y = 0;
        this.targetX = 0;
        this.targetY = 0;
        this.zoom = 1;
        this.targetZoom = 1;
    }

    follow(target) {
        this.targetX = target.x;
        this.targetY = target.y;
    }

    update() {
        this.x += (this.targetX - this.x) * CONFIG.CAMERA_SMOOTH;
        this.y += (this.targetY - this.y) * CONFIG.CAMERA_SMOOTH;
        this.zoom += (this.targetZoom - this.zoom) * 0.1;
    }

    zoomBy(delta) {
        this.targetZoom = clamp(this.targetZoom + delta, CONFIG.MIN_ZOOM, CONFIG.MAX_ZOOM);
    }
}

// ==================== 游戏主类 ====================
class Game {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.minimapCanvas = document.getElementById('minimapCanvas');
        this.minimapCtx = this.minimapCanvas.getContext('2d');

        this.resize();
        window.addEventListener('resize', () => this.resize());

        this.camera = new Camera();
        this.player = null;
        this.playerBalls = [];
        this.aiBalls = [];
        this.foods = [];
        this.mouseX = 0;
        this.mouseY = 0;
        this.gameOver = false;
        this.animationId = null;
        this.splitCooldownEnd = 0;

        this.setupEventListeners();
        this.init();
    }

    resize() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
        this.minimapCanvas.width = 180;
        this.minimapCanvas.height = 180;
    }

    setupEventListeners() {
        this.canvas.addEventListener('mousemove', (e) => {
            this.mouseX = e.clientX;
            this.mouseY = e.clientY;
        });

        this.canvas.addEventListener('wheel', (e) => {
            e.preventDefault();
            const delta = e.deltaY > 0 ? -0.1 : 0.1;
            this.camera.zoomBy(delta);
        });

        window.addEventListener('keydown', (e) => {
            if (e.code === 'Space' && !this.gameOver) {
                e.preventDefault();
                this.splitPlayer();
            }
        });
    }

    init() {
        this.player = new Player(CONFIG.MAP_WIDTH / 2, CONFIG.MAP_HEIGHT / 2);
        this.playerBalls = [this.player];

        this.camera.x = this.player.x;
        this.camera.y = this.player.y;
        this.camera.targetX = this.player.x;
        this.camera.targetY = this.player.y;

        this.aiBalls = this.createAIs();
        this.foods = Array.from({ length: CONFIG.FOOD_COUNT_TARGET }, () => new Food());

        this.gameOver = false;
        document.getElementById('gameOverOverlay').style.display = 'none';

        this.gameLoop();
    }

    createAIs() {
        const ais = [];
        const aiNames = ['猎手', '狂狼', '猛虎', '狐狸', '熊猫', '企鹅', '章鱼', '海豚', '狮子', '豹子', '绵羊', '兔子', '乌龟', '鹿儿', '蜜蜂'];

        for (let i = 0; i < CONFIG.AI_COUNT; i++) {
            let type;
            if (i < CONFIG.AI_AGGRESSIVE) {
                type = 'aggressive';
            } else if (i < CONFIG.AI_AGGRESSIVE + CONFIG.AI_NORMAL) {
                type = 'normal';
            } else {
                type = 'conservative';
            }

            ais.push(new AI(
                randomRange(100, CONFIG.MAP_WIDTH - 100),
                randomRange(100, CONFIG.MAP_HEIGHT - 100),
                aiNames[i % aiNames.length] + (ais.filter(a => a.name === aiNames[i % aiNames.length]).length > 0 ? '_' + Math.floor(i / aiNames.length) : ''),
                type
            ));
        }

        return ais;
    }

    splitPlayer() {
        const now = Date.now();
        if (now < this.splitCooldownEnd || this.playerBalls.length >= CONFIG.MAX_BALLS) {
            return;
        }

        const newBalls = [];

        this.playerBalls.forEach(ball => {
            if (ball.radius >= CONFIG.MIN_SPLIT_RADIUS) {
                const newMass = ball.mass / 2;
                ball.mass = newMass;

                const newBall = new Ball(ball.x, ball.y, newMass, ball.color, ball.name);
                newBall.parent = ball;
                newBall.splitTime = Date.now();
                newBall.isPlayer = true;

                const angle = Math.atan2(this.mouseY - this.canvas.height / 2,
                    this.mouseX - this.canvas.width / 2);
                const splitDist = ball.radius * 0.5;
                newBall.x = ball.x + Math.cos(angle) * splitDist;
                newBall.y = ball.y + Math.sin(angle) * splitDist;

                const speed = getSpeedByRadius(ball.radius) * 1.5;
                newBall.vx = Math.cos(angle) * speed;
                newBall.vy = Math.sin(angle) * speed;

                newBalls.push(newBall);
            }
        });

        this.playerBalls.push(...newBalls);
        this.splitCooldownEnd = now + CONFIG.SPLIT_COOLDOWN;
    }

    updatePlayerMovement() {
        const centerX = this.canvas.width / 2;
        const centerY = this.canvas.height / 2;

        this.playerBalls.forEach(ball => {
            const dx = this.mouseX - centerX;
            const dy = this.mouseY - centerY;
            const dist = Math.sqrt(dx * dx + dy * dy);

            if (dist > 10) {
                const speed = getSpeedByMass(ball.mass) * 0.7;
                ball.vx = (dx / dist) * speed;
                ball.vy = (dy / dist) * speed;
            }
        });
    }

    updateAI() {
        const allBalls = [...this.playerBalls, ...this.aiBalls];

        this.aiBalls.forEach(ai => {
            ai.think(allBalls, this.foods);
            ai.moveTo(ai.targetX, ai.targetY);
        });
    }

    updateBalls() {
        [...this.playerBalls, ...this.aiBalls].forEach(ball => ball.update());
    }

    mergeBalls() {
        for (let i = 0; i < this.playerBalls.length; i++) {
            for (let j = i + 1; j < this.playerBalls.length; j++) {
                const ball1 = this.playerBalls[i];
                const ball2 = this.playerBalls[j];

                if (ball1.canMerge(ball2) && distance(ball1.x, ball1.y, ball2.x, ball2.y) < ball1.radius) {
                    ball1.merge(ball2);
                    this.playerBalls.splice(j, 1);
                    j--;
                }
            }
        }
    }

    checkFoodCollision() {
        const allBalls = [...this.playerBalls, ...this.aiBalls];

        allBalls.forEach(ball => {
            this.foods.forEach(food => {
                if (!food.active) return;

                const dist = distance(ball.x, ball.y, food.x, food.y);
                if (dist < ball.radius + food.radius) {
                    ball.mass += food.mass;
                    food.active = false;
                    food.respawnTimer = 60;
                }
            });
        });

        this.foods.forEach(food => {
            if (!food.active) {
                food.respawnTimer--;
                if (food.respawnTimer <= 0) {
                    food.respawn();
                }
            }
        });
    }

    checkBallCollision() {
        const allBalls = [...this.playerBalls, ...this.aiBalls];

        for (let i = 0; i < allBalls.length; i++) {
            for (let j = i + 1; j < allBalls.length; j++) {
                const ball1 = allBalls[i];
                const ball2 = allBalls[j];

                if (ball1.parent === ball2 || ball2.parent === ball1) continue;

                const dist = distance(ball1.x, ball1.y, ball2.x, ball2.y);
                const eatThreshold = Math.max(ball1.radius, ball2.radius) * 0.8;

                if (dist < eatThreshold) {
                    const larger = ball1.mass > ball2.mass ? ball1 : ball2;
                    const smaller = ball1.mass > ball2.mass ? ball2 : ball1;

                    if (larger.mass > smaller.mass * CONFIG.EAT_THRESHOLD) {
                        larger.mass += smaller.mass * 0.8;

                        if (smaller.isPlayer) {
                            this.playerBalls = this.playerBalls.filter(b => b !== smaller);
                            if (this.playerBalls.length === 0) {
                                this.endGame();
                            }
                        } else if (smaller.isAI) {
                            this.aiBalls = this.aiBalls.filter(b => b !== smaller);
                            if (this.aiBalls.length < CONFIG.AI_COUNT) {
                                this.aiBalls.push(this.respawnAI());
                            }
                        }
                    }
                }
            }
        }
    }

    respawnAI() {
        const aiNames = ['猎手', '狂狼', '猛虎', '狐狸', '熊猫', '企鹅', '章鱼', '海豚', '狮子', '豹子', '绵羊', '兔子', '乌龟', '鹿儿', '蜜蜂'];
        const usedNames = this.aiBalls.map(a => a.name);
        const availableNames = aiNames.filter(n => !usedNames.includes(n));
        const baseName = availableNames.length > 0 ? randomChoice(availableNames) : randomChoice(aiNames);
        const name = baseName + '_' + Date.now();

        const types = ['aggressive', 'normal', 'conservative'];
        const type = randomChoice(types);

        return new AI(
            randomRange(100, CONFIG.MAP_WIDTH - 100),
            randomRange(100, CONFIG.MAP_HEIGHT - 100),
            name,
            type
        );
    }

    manageFoodPopulation() {
        const activeFoods = this.foods.filter(f => f.active).length;

        if (activeFoods < CONFIG.FOOD_COUNT_MIN) {
            const needed = CONFIG.FOOD_COUNT_TARGET - this.foods.length;
            for (let i = 0; i < needed && this.foods.length < CONFIG.FOOD_COUNT_MAX; i++) {
                this.foods.push(new Food());
            }
        }
    }

    endGame() {
        this.gameOver = true;
        const totalMass = Math.floor(this.playerBalls.reduce((sum, ball) => sum + ball.mass, 0));
        document.getElementById('finalScore').textContent = totalMass;
        document.getElementById('gameOverOverlay').style.display = 'flex';
        cancelAnimationFrame(this.animationId);
    }

    updateCamera() {
        if (this.playerBalls.length > 0) {
            const mainBall = this.playerBalls.reduce((a, b) => a.mass > b.mass ? a : b);
            this.camera.follow(mainBall);
        }
        this.camera.update();
    }

    updateUI() {
        const totalMass = Math.floor(this.playerBalls.reduce((sum, ball) => sum + ball.mass, 0));
        document.getElementById('scoreDisplay').textContent = totalMass;
        document.getElementById('massDisplay').textContent = totalMass;

        const allBalls = [
            { name: '玩家', mass: totalMass, color: COLORS.PLAYER, isPlayer: true },
            ...this.aiBalls.map(ai => ({ name: ai.name, mass: Math.floor(ai.mass), color: ai.color, isPlayer: false }))
        ];

        allBalls.sort((a, b) => b.mass - a.mass);

        const rankingHTML = allBalls.slice(0, 5).map((ball, index) => {
            const isCurrentPlayer = ball.isPlayer && index === 0;
            const fontWeight = isCurrentPlayer ? 'bold' : 'normal';
            return `
                <div class="ranking-item" style="font-weight: ${fontWeight}">
                    <span class="ranking-position">${index + 1}</span>
                    <span class="ranking-color" style="background-color: ${ball.color}; color: ${ball.color}"></span>
                    <span class="ranking-name">${ball.name}</span>
                    <span class="ranking-score">${ball.mass}</span>
                </div>
            `;
        }).join('');

        document.getElementById('rankingList').innerHTML = rankingHTML;

        // 更新详细排行榜
        this.updateLeaderboard(allBalls, totalMass);
    }

    updateLeaderboard(allBalls, playerMass) {
        // 找到玩家排名
        const playerRank = allBalls.findIndex(b => b.isPlayer) + 1;
        const prevPlayerRank = this.prevPlayerRank || playerRank;

        // 更新玩家排名卡片
        document.getElementById('playerRankBadge').textContent = playerRank;
        document.getElementById('playerRankName').textContent = '玩家';
        document.getElementById('playerRankScore').textContent = playerMass;

        // 更新排名趋势
        const trendElement = document.getElementById('playerRankTrend');
        let trendIcon, trendText, trendClass;
        if (playerRank < prevPlayerRank) {
            trendIcon = '↑';
            trendText = '上升';
            trendClass = 'trend-up';
        } else if (playerRank > prevPlayerRank) {
            trendIcon = '↓';
            trendText = '下降';
            trendClass = 'trend-down';
        } else {
            trendIcon = '→';
            trendText = '持平';
            trendClass = 'trend-same';
        }
        trendElement.innerHTML = `<span class="trend-icon ${trendClass}">${trendIcon}</span><span class="trend-text">${trendText}</span>`;

        this.prevPlayerRank = playerRank;

        // 更新TOP 10列表
        this.updateTopList(allBalls);

        // 更新附近玩家列表
        this.updateAroundList(allBalls, playerRank);
    }

    updateTopList(allBalls) {
        const topList = document.getElementById('topRankList');
        const top10 = allBalls.slice(0, 10);

        topList.innerHTML = top10.map((ball, index) => {
            const positionClass = index < 3 ? `top${index + 1}` : 'other';
            const isPlayer = ball.isPlayer;
            return `
                <div class="rank-item ${isPlayer ? 'current-player' : ''} ${index < 3 ? 'rank-item-top3' : ''}">
                    <span class="rank-position ${positionClass}">${index + 1}</span>
                    <span class="rank-color" style="background-color: ${ball.color}"></span>
                    <span class="rank-name">${ball.name}</span>
                    <span class="rank-score">${ball.mass}</span>
                </div>
            `;
        }).join('');
    }

    updateAroundList(allBalls, playerRank) {
        const aroundList = document.getElementById('aroundRankList');
        const startIndex = Math.max(0, playerRank - 3);
        const endIndex = Math.min(allBalls.length, playerRank + 2);
        const aroundPlayers = allBalls.slice(startIndex, endIndex);

        aroundList.innerHTML = aroundPlayers.map((ball, i) => {
            const actualRank = startIndex + i + 1;
            const positionClass = actualRank <= 3 ? `top${actualRank}` : 'other';
            const isPlayer = ball.isPlayer;
            return `
                <div class="rank-item ${isPlayer ? 'current-player' : ''}">
                    <span class="rank-position ${positionClass}">${actualRank}</span>
                    <span class="rank-color" style="background-color: ${ball.color}"></span>
                    <span class="rank-name">${ball.name}</span>
                    <span class="rank-score">${ball.mass}</span>
                </div>
            `;
        }).join('');
    }

    drawGrid() {
        const gridSize = 50;
        const startX = Math.floor((this.camera.x - this.canvas.width / 2 / this.camera.zoom) / gridSize) * gridSize;
        const startY = Math.floor((this.camera.y - this.canvas.height / 2 / this.camera.zoom) / gridSize) * gridSize;
        const endX = this.camera.x + this.canvas.width / 2 / this.camera.zoom;
        const endY = this.camera.y + this.canvas.height / 2 / this.camera.zoom;

        this.ctx.strokeStyle = COLORS.GRID;
        this.ctx.lineWidth = 1;

        for (let x = startX; x < endX; x += gridSize) {
            const screenX = (x - this.camera.x) * this.camera.zoom + this.canvas.width / 2;
            this.ctx.beginPath();
            this.ctx.moveTo(screenX, 0);
            this.ctx.lineTo(screenX, this.canvas.height);
            this.ctx.stroke();
        }

        for (let y = startY; y < endY; y += gridSize) {
            const screenY = (y - this.camera.y) * this.camera.zoom + this.canvas.height / 2;
            this.ctx.beginPath();
            this.ctx.moveTo(0, screenY);
            this.ctx.lineTo(this.canvas.width, screenY);
            this.ctx.stroke();
        }
    }

    drawBorder() {
        this.ctx.strokeStyle = COLORS.BORDER;
        this.ctx.lineWidth = 5;

        const left = (0 - this.camera.x) * this.camera.zoom + this.canvas.width / 2;
        const top = (0 - this.camera.y) * this.camera.zoom + this.canvas.height / 2;
        const right = (CONFIG.MAP_WIDTH - this.camera.x) * this.camera.zoom + this.canvas.width / 2;
        const bottom = (CONFIG.MAP_HEIGHT - this.camera.y) * this.camera.zoom + this.canvas.height / 2;

        this.ctx.strokeRect(left, top, right - left, bottom - top);
    }

    drawFood() {
        this.foods.forEach(food => {
            if (!food.active) return;

            const screenX = (food.x - this.camera.x) * this.camera.zoom + this.canvas.width / 2;
            const screenY = (food.y - this.camera.y) * this.camera.zoom + this.canvas.height / 2;
            const screenRadius = food.radius * this.camera.zoom * (1 + Math.sin(food.pulsePhase) * 0.2);

            if (screenX < -50 || screenX > this.canvas.width + 50 ||
                screenY < -50 || screenY > this.canvas.height + 50) {
                return;
            }

            this.ctx.beginPath();
            this.ctx.arc(screenX, screenY, screenRadius, 0, Math.PI * 2);
            this.ctx.fillStyle = food.color;
            this.ctx.fill();
        });
    }

    drawBall(ball) {
        const screenX = (ball.x - this.camera.x) * this.camera.zoom + this.canvas.width / 2;
        const screenY = (ball.y - this.camera.y) * this.camera.zoom + this.canvas.height / 2;
        const screenRadius = ball.radius * this.camera.zoom;

        if (screenX < -screenRadius * 2 || screenX > this.canvas.width + screenRadius * 2 ||
            screenY < -screenRadius * 2 || screenY > this.canvas.height + screenRadius * 2) {
            return;
        }

        this.ctx.beginPath();
        this.ctx.arc(screenX, screenY, screenRadius, 0, Math.PI * 2);

        const gradient = this.ctx.createRadialGradient(
            screenX - screenRadius * 0.3, screenY - screenRadius * 0.3, 0,
            screenX, screenY, screenRadius
        );
        gradient.addColorStop(0, this.lightenColor(ball.color, 30));
        gradient.addColorStop(1, ball.color);

        this.ctx.fillStyle = gradient;
        this.ctx.fill();

        if (ball.isPlayer) {
            this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
            this.ctx.lineWidth = 2;
            this.ctx.stroke();
        }

        if (screenRadius > 15) {
            this.ctx.fillStyle = '#fff';
            this.ctx.font = `${Math.max(12, screenRadius * 0.5)}px Arial`;
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText(ball.name, screenX, screenY);
        }
    }

    lightenColor(color, percent) {
        const num = parseInt(color.replace('#', ''), 16);
        const amt = Math.round(2.55 * percent);
        const R = (num >> 16) + amt;
        const G = (num >> 8 & 0x00FF) + amt;
        const B = (num & 0x0000FF) + amt;
        return '#' + (0x1000000 +
            (R < 255 ? R < 1 ? 0 : R : 255) * 0x10000 +
            (G < 255 ? G < 1 ? 0 : G : 255) * 0x100 +
            (B < 255 ? B < 1 ? 0 : B : 255)
        ).toString(16).slice(1);
    }

    drawBalls() {
        const sortedBalls = [...this.aiBalls, ...this.playerBalls]
            .sort((a, b) => a.radius - b.radius);

        sortedBalls.forEach(ball => this.drawBall(ball));
    }

    drawMinimap() {
        const ctx = this.minimapCtx;
        const scale = 180 / CONFIG.MAP_WIDTH;

        ctx.fillStyle = 'rgba(26, 26, 46, 0.8)';
        ctx.fillRect(0, 0, 180, 180);

        this.foods.forEach(food => {
            if (!food.active) return;
            const x = food.x * scale;
            const y = food.y * scale;
            ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
            ctx.fillRect(x, y, 2, 2);
        });

        this.aiBalls.forEach(ai => {
            const x = ai.x * scale;
            const y = ai.y * scale;
            const r = Math.max(2, ai.radius * scale);
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fillStyle = ai.color;
            ctx.fill();
        });

        this.playerBalls.forEach(ball => {
            const x = ball.x * scale;
            const y = ball.y * scale;
            const r = Math.max(3, ball.radius * scale);
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fillStyle = COLORS.PLAYER;
            ctx.fill();
        });

        const viewLeft = (this.camera.x - this.canvas.width / 2 / this.camera.zoom) * scale;
        const viewTop = (this.camera.y - this.canvas.height / 2 / this.camera.zoom) * scale;
        const viewWidth = (this.canvas.width / this.camera.zoom) * scale;
        const viewHeight = (this.canvas.height / this.camera.zoom) * scale;

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.lineWidth = 1;
        ctx.strokeRect(viewLeft, viewTop, viewWidth, viewHeight);
    }

    drawCursor() {
        const size = 15;
        this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
        this.ctx.lineWidth = 2;

        this.ctx.beginPath();
        this.ctx.moveTo(this.mouseX - size, this.mouseY);
        this.ctx.lineTo(this.mouseX + size, this.mouseY);
        this.ctx.moveTo(this.mouseX, this.mouseY - size);
        this.ctx.lineTo(this.mouseX, this.mouseY + size);
        this.ctx.stroke();

        this.ctx.beginPath();
        this.ctx.arc(this.mouseX, this.mouseY, 5, 0, Math.PI * 2);
        this.ctx.stroke();
    }

    gameLoop() {
        if (this.gameOver) return;

        this.updatePlayerMovement();
        this.updateAI();
        this.updateBalls();
        this.mergeBalls();
        this.checkFoodCollision();
        this.checkBallCollision();
        this.manageFoodPopulation();
        this.updateCamera();

        this.ctx.fillStyle = COLORS.BACKGROUND;
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        this.drawGrid();
        this.drawBorder();
        this.drawFood();
        this.drawBalls();
        this.drawCursor();
        this.drawMinimap();

        this.updateUI();

        this.animationId = requestAnimationFrame(() => this.gameLoop());
    }
}

// ==================== 登录功能 ====================
let game;
let isLoggedIn = false;

// 登录表单元素
const loginOverlay = document.getElementById('loginOverlay');
const loginForm = document.getElementById('loginForm');
const usernameInput = document.getElementById('username');
const passwordInput = document.getElementById('password');
const passwordToggle = document.getElementById('passwordToggle');
const rememberMeCheckbox = document.getElementById('rememberMe');
const loginBtn = document.getElementById('loginBtn');
const loginStatus = document.getElementById('loginStatus');
const forgotPassword = document.getElementById('forgotPassword');
const registerLink = document.getElementById('registerLink');

// 显示登录状态
function showLoginStatus(message, type) {
    loginStatus.textContent = message;
    loginStatus.className = `login-status show ${type}`;
    setTimeout(() => {
        loginStatus.classList.remove('show');
    }, 3000);
}

// 验证用户名
function validateUsername() {
    const value = usernameInput.value.trim();
    const errorElement = document.getElementById('usernameError');

    if (!value) {
        usernameInput.classList.add('error');
        errorElement.textContent = '请输入用户名';
        errorElement.classList.add('show');
        return false;
    }

    if (value.length < 3 || value.length > 20) {
        usernameInput.classList.add('error');
        errorElement.textContent = '用户名长度需在3-20位之间';
        errorElement.classList.add('show');
        return false;
    }

    usernameInput.classList.remove('error');
    errorElement.classList.remove('show');
    return true;
}

// 验证密码
function validatePassword() {
    const value = passwordInput.value;
    const errorElement = document.getElementById('passwordError');

    if (!value) {
        passwordInput.classList.add('error');
        errorElement.textContent = '请输入密码';
        errorElement.classList.add('show');
        return false;
    }

    if (value.length < 6) {
        passwordInput.classList.add('error');
        errorElement.textContent = '密码长度至少6位';
        errorElement.classList.add('show');
        return false;
    }

    passwordInput.classList.remove('error');
    errorElement.classList.remove('show');
    return true;
}

// 切换密码可见性
passwordToggle.addEventListener('click', () => {
    const type = passwordInput.type === 'password' ? 'text' : 'password';
    passwordInput.type = type;
    passwordToggle.textContent = type === 'password' ? '👁' : '🙈';
});

// 获取所有用户数据
function getUsers() {
    const users = localStorage.getItem('gameUsers');
    if (users) {
        return JSON.parse(users);
    }
    // 初始化预设测试用户
    const defaultUsers = [
        { username: 'admin', password: '123456', email: 'admin@example.com' },
        { username: 'test', password: 'test123', email: 'test@example.com' }
    ];
    localStorage.setItem('gameUsers', JSON.stringify(defaultUsers));
    return defaultUsers;
}

// 保存用户数据
function saveUsers(users) {
    localStorage.setItem('gameUsers', JSON.stringify(users));
}

// 模拟登录API
async function simulateLogin(username, password, rememberMe) {
    await new Promise(resolve => setTimeout(resolve, 1500));

    const users = getUsers();
    const user = users.find(u => u.username === username);

    if (user && user.password === password) {
        return { success: true, message: '登录成功' };
    }

    return { success: false, message: '用户名或密码错误' };
}

// 登录表单提交
loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    // 防止重复提交
    if (loginBtn.classList.contains('loading')) return;

    // 验证表单
    const isUsernameValid = validateUsername();
    const isPasswordValid = validatePassword();

    if (!isUsernameValid || !isPasswordValid) {
        showLoginStatus('请修正表单中的错误', 'error');
        return;
    }

    // 设置加载状态
    loginBtn.classList.add('loading');
    loginBtn.disabled = true;

    try {
        const response = await simulateLogin(
            usernameInput.value.trim(),
            passwordInput.value,
            rememberMeCheckbox.checked
        );

        if (response.success) {
            showLoginStatus(response.message, 'success');

            // 保存记住我状态
            if (rememberMeCheckbox.checked) {
                localStorage.setItem('rememberedUser', usernameInput.value.trim());
                localStorage.setItem('rememberMe', 'true');
            } else {
                localStorage.removeItem('rememberedUser');
                localStorage.removeItem('rememberMe');
            }

            // 隐藏登录界面，显示开始游戏界面
            setTimeout(() => {
                loginOverlay.classList.add('hidden');
                isLoggedIn = true;
                const currentUser = usernameInput.value.trim();
                localStorage.setItem('currentUser', currentUser);
                document.getElementById('welcomeUsername').textContent = `欢迎回来，${currentUser}！`;
                startGameOverlay.classList.remove('hidden');
            }, 1500);
        } else {
            showLoginStatus(response.message, 'error');
        }
    } catch (error) {
        showLoginStatus('登录失败，请稍后重试', 'error');
    } finally {
        loginBtn.classList.remove('loading');
        loginBtn.disabled = false;
    }
});

// 忘记密码
forgotPassword.addEventListener('click', (e) => {
    e.preventDefault();
    showLoginStatus('忘记密码功能开发中', 'error');
});

// 注册链接
registerLink.addEventListener('click', (e) => {
    e.preventDefault();
    loginOverlay.classList.add('hidden');
    registerOverlay.classList.remove('hidden');
});

// 输入验证
usernameInput.addEventListener('blur', validateUsername);
usernameInput.addEventListener('input', () => {
    if (usernameInput.classList.contains('error')) {
        validateUsername();
    }
});

passwordInput.addEventListener('blur', validatePassword);
passwordInput.addEventListener('input', () => {
    if (passwordInput.classList.contains('error')) {
        validatePassword();
    }
});

// 开始游戏界面元素
const startGameOverlay = document.getElementById('startGameOverlay');
const startBtn = document.getElementById('startBtn');

// 开始游戏按钮
startBtn.addEventListener('click', () => {
    startGameOverlay.classList.add('hidden');
    game = new Game();
});

// 排行榜面板元素
const leaderboardOverlay = document.getElementById('leaderboardOverlay');
const closeLeaderboardBtn = document.getElementById('closeLeaderboard');
const rankingPanel = document.getElementById('rankingList').parentElement;

// 打开排行榜
rankingPanel.addEventListener('click', () => {
    leaderboardOverlay.classList.add('show');
});

// 关闭排行榜
closeLeaderboardBtn.addEventListener('click', () => {
    leaderboardOverlay.classList.remove('show');
});

// 排行榜标签页切换
document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        const tab = btn.dataset.tab;
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.rank-list').forEach(list => list.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById(`${tab}RankList`).classList.add('active');
    });
});

// 加载记住的用户
document.addEventListener('DOMContentLoaded', () => {
    const rememberedUser = localStorage.getItem('rememberedUser');
    const shouldRemember = localStorage.getItem('rememberMe') === 'true';

    if (rememberedUser && shouldRemember) {
        usernameInput.value = rememberedUser;
        rememberMeCheckbox.checked = true;
    }
});

// ==================== 注册功能 ====================
const registerOverlay = document.getElementById('registerOverlay');
const registerForm = document.getElementById('registerForm');
const regUsernameInput = document.getElementById('regUsername');
const regEmailInput = document.getElementById('regEmail');
const regPasswordInput = document.getElementById('regPassword');
const regConfirmPasswordInput = document.getElementById('regConfirmPassword');
const regPasswordToggle = document.getElementById('regPasswordToggle');
const regConfirmPasswordToggle = document.getElementById('regConfirmPasswordToggle');
const registerBtn = document.getElementById('registerBtn');
const registerStatus = document.getElementById('registerStatus');
const backToLogin = document.getElementById('backToLogin');

// 显示注册状态
function showRegisterStatus(message, type) {
    registerStatus.textContent = message;
    registerStatus.className = `login-status show ${type}`;
    setTimeout(() => {
        registerStatus.classList.remove('show');
    }, 3000);
}

// 验证注册用户名
function validateRegUsername() {
    const value = regUsernameInput.value.trim();
    const errorElement = document.getElementById('regUsernameError');

    if (!value) {
        regUsernameInput.classList.add('error');
        errorElement.textContent = '请输入用户名';
        errorElement.classList.add('show');
        return false;
    }

    if (value.length < 3 || value.length > 20) {
        regUsernameInput.classList.add('error');
        errorElement.textContent = '用户名长度需在3-20位之间';
        errorElement.classList.add('show');
        return false;
    }

    if (!/^[a-zA-Z0-9_]+$/.test(value)) {
        regUsernameInput.classList.add('error');
        errorElement.textContent = '用户名只能包含字母、数字和下划线';
        errorElement.classList.add('show');
        return false;
    }

    regUsernameInput.classList.remove('error');
    errorElement.classList.remove('show');
    return true;
}

// 验证邮箱
function validateRegEmail() {
    const value = regEmailInput.value.trim();
    const errorElement = document.getElementById('regEmailError');
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!value) {
        regEmailInput.classList.add('error');
        errorElement.textContent = '请输入邮箱地址';
        errorElement.classList.add('show');
        return false;
    }

    if (!emailRegex.test(value)) {
        regEmailInput.classList.add('error');
        errorElement.textContent = '请输入有效的邮箱格式';
        errorElement.classList.add('show');
        return false;
    }

    regEmailInput.classList.remove('error');
    errorElement.classList.remove('show');
    return true;
}

// 验证密码
function validateRegPassword() {
    const value = regPasswordInput.value;
    const errorElement = document.getElementById('regPasswordError');

    if (!value) {
        regPasswordInput.classList.add('error');
        errorElement.textContent = '请输入密码';
        errorElement.classList.add('show');
        return false;
    }

    if (value.length < 6) {
        regPasswordInput.classList.add('error');
        errorElement.textContent = '密码长度至少6位';
        errorElement.classList.add('show');
        return false;
    }

    regPasswordInput.classList.remove('error');
    errorElement.classList.remove('show');
    return true;
}

// 验证确认密码
function validateRegConfirmPassword() {
    const value = regConfirmPasswordInput.value;
    const errorElement = document.getElementById('regConfirmPasswordError');

    if (!value) {
        regConfirmPasswordInput.classList.add('error');
        errorElement.textContent = '请再次输入密码';
        errorElement.classList.add('show');
        return false;
    }

    if (value !== regPasswordInput.value) {
        regConfirmPasswordInput.classList.add('error');
        errorElement.textContent = '两次输入的密码不一致';
        errorElement.classList.add('show');
        return false;
    }

    regConfirmPasswordInput.classList.remove('error');
    errorElement.classList.remove('show');
    return true;
}

// 切换密码可见性
regPasswordToggle.addEventListener('click', () => {
    const type = regPasswordInput.type === 'password' ? 'text' : 'password';
    regPasswordInput.type = type;
    regPasswordToggle.textContent = type === 'password' ? '👁' : '🙈';
});

regConfirmPasswordToggle.addEventListener('click', () => {
    const type = regConfirmPasswordInput.type === 'password' ? 'text' : 'password';
    regConfirmPasswordInput.type = type;
    regConfirmPasswordToggle.textContent = type === 'password' ? '👁' : '🙈';
});

// 模拟注册API
async function simulateRegister(username, email, password) {
    await new Promise(resolve => setTimeout(resolve, 1500));

    const users = getUsers();

    // 检查用户名是否已存在
    if (users.some(u => u.username === username)) {
        return { success: false, message: '用户名已存在' };
    }

    // 检查邮箱是否已注册
    if (users.some(u => u.email === email)) {
        return { success: false, message: '该邮箱已注册' };
    }

    // 保存新用户
    const newUser = { username, password, email };
    users.push(newUser);
    saveUsers(users);

    return { success: true, message: '注册成功' };
}

// 注册表单提交
registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    // 防止重复提交
    if (registerBtn.classList.contains('loading')) return;

    // 验证表单
    const isUsernameValid = validateRegUsername();
    const isEmailValid = validateRegEmail();
    const isPasswordValid = validateRegPassword();
    const isConfirmValid = validateRegConfirmPassword();

    if (!isUsernameValid || !isEmailValid || !isPasswordValid || !isConfirmValid) {
        showRegisterStatus('请修正表单中的错误', 'error');
        return;
    }

    // 设置加载状态
    registerBtn.classList.add('loading');
    registerBtn.disabled = true;

    try {
        const response = await simulateRegister(
            regUsernameInput.value.trim(),
            regEmailInput.value.trim(),
            regPasswordInput.value
        );

        if (response.success) {
            showRegisterStatus(response.message, 'success');

            // 注册成功后自动填充登录表单并切换到登录界面
            setTimeout(() => {
                usernameInput.value = regUsernameInput.value.trim();
                passwordInput.value = '';
                registerOverlay.classList.add('hidden');
                loginOverlay.classList.remove('hidden');
                showLoginStatus('注册成功，请登录', 'success');
            }, 1500);
        } else {
            showRegisterStatus(response.message, 'error');
        }
    } catch (error) {
        showRegisterStatus('注册失败，请稍后重试', 'error');
    } finally {
        registerBtn.classList.remove('loading');
        registerBtn.disabled = false;
    }
});

// 返回登录
backToLogin.addEventListener('click', (e) => {
    e.preventDefault();
    registerOverlay.classList.add('hidden');
    loginOverlay.classList.remove('hidden');
});

// 注册输入验证
regUsernameInput.addEventListener('blur', validateRegUsername);
regUsernameInput.addEventListener('input', () => {
    if (regUsernameInput.classList.contains('error')) {
        validateRegUsername();
    }
});

regEmailInput.addEventListener('blur', validateRegEmail);
regEmailInput.addEventListener('input', () => {
    if (regEmailInput.classList.contains('error')) {
        validateRegEmail();
    }
});

regPasswordInput.addEventListener('blur', validateRegPassword);
regPasswordInput.addEventListener('input', () => {
    if (regPasswordInput.classList.contains('error')) {
        validateRegPassword();
    }
    // 同步验证确认密码
    if (regConfirmPasswordInput.value && regConfirmPasswordInput.classList.contains('error')) {
        validateRegConfirmPassword();
    }
});

regConfirmPasswordInput.addEventListener('blur', validateRegConfirmPassword);
regConfirmPasswordInput.addEventListener('input', () => {
    if (regConfirmPasswordInput.classList.contains('error')) {
        validateRegConfirmPassword();
    }
});

// ==================== 移动端触摸控制 ====================
class MobileControls {
    constructor() {
        this.joystickContainer = document.getElementById('joystickContainer');
        this.joystickBg = document.getElementById('joystickBg');
        this.joystickStick = document.getElementById('joystickStick');
        this.splitButton = document.getElementById('splitButton');
        this.splitCooldown = document.getElementById('splitCooldown');

        this.joystickActive = false;
        this.joystickTouchId = null;
        this.joystickStartX = 0;
        this.joystickStartY = 0;
        this.joystickOffsetX = 0;
        this.joystickOffsetY = 0;

        this.splitCooldownTime = 0;
        this.splitCooldownInterval = null;

        this.setupEventListeners();
        this.startCooldownUpdate();
    }

    setupEventListeners() {
        // 虚拟摇杆触摸事件
        this.joystickContainer.addEventListener('touchstart', (e) => {
            e.preventDefault();
            const touch = e.touches[0];
            this.joystickActive = true;
            this.joystickTouchId = touch.identifier;

            const rect = this.joystickContainer.getBoundingClientRect();
            this.joystickStartX = touch.clientX - rect.left;
            this.joystickStartY = touch.clientY - rect.top;

            this.updateJoystickStick(0, 0);
        }, { passive: false });

        this.joystickContainer.addEventListener('touchmove', (e) => {
            if (!this.joystickActive) return;
            e.preventDefault();

            for (let i = 0; i < e.touches.length; i++) {
                if (e.touches[i].identifier === this.joystickTouchId) {
                    const touch = e.touches[i];
                    const rect = this.joystickContainer.getBoundingClientRect();
                    const x = touch.clientX - rect.left - this.joystickStartX;
                    const y = touch.clientY - rect.top - this.joystickStartY;

                    this.updateJoystickStick(x, y);
                    this.sendMovement(x, y);
                    break;
                }
            }
        }, { passive: false });

        this.joystickContainer.addEventListener('touchend', (e) => {
            for (let i = 0; i < e.changedTouches.length; i++) {
                if (e.changedTouches[i].identifier === this.joystickTouchId) {
                    this.joystickActive = false;
                    this.joystickTouchId = null;
                    this.updateJoystickStick(0, 0);
                    this.sendMovement(0, 0);
                    break;
                }
            }
        }, { passive: false });

        // 分裂按钮触摸事件
        this.splitButton.addEventListener('touchstart', (e) => {
            e.preventDefault();
            this.handleSplit();
        }, { passive: false });

        // 双指缩放事件
        document.addEventListener('touchstart', (e) => {
            if (e.touches.length >= 2) {
                this.startPinchZoom(e);
            }
        }, { passive: false });

        document.addEventListener('touchmove', (e) => {
            if (e.touches.length >= 2 && this.pinchActive) {
                e.preventDefault();
                this.updatePinchZoom(e);
            }
        }, { passive: false });

        document.addEventListener('touchend', (e) => {
            if (e.touches.length < 2) {
                this.pinchActive = false;
            }
        }, { passive: false });
    }

    updateJoystickStick(x, y) {
        const maxOffset = 40;
        const distance = Math.sqrt(x * x + y * y);

        if (distance > maxOffset) {
            x = (x / distance) * maxOffset;
            y = (y / distance) * maxOffset;
        }

        this.joystickOffsetX = x;
        this.joystickOffsetY = y;

        this.joystickStick.style.transform = `translate(${x}px, ${y}px)`;
    }

    sendMovement(x, y) {
        if (game) {
            const maxOffset = 40;
            const distance = Math.sqrt(x * x + y * y);

            if (distance > 0) {
                game.targetMouseX = game.camera.x + (x / maxOffset) * 1000;
                game.targetMouseY = game.camera.y + (y / maxOffset) * 1000;
            }
        }
    }

    handleSplit() {
        if (game && this.splitCooldownTime <= 0) {
            game.splitPlayer();
            this.splitCooldownTime = CONFIG.SPLIT_COOLDOWN / 1000;
            this.updateSplitCooldownDisplay();
        }
    }

    startCooldownUpdate() {
        this.splitCooldownInterval = setInterval(() => {
            if (this.splitCooldownTime > 0) {
                this.splitCooldownTime = Math.max(0, this.splitCooldownTime - 1);
                this.updateSplitCooldownDisplay();
            }
        }, 1000);
    }

    updateSplitCooldownDisplay() {
        if (this.splitCooldownTime > 0) {
            this.splitCooldown.textContent = this.splitCooldownTime;
            this.splitButton.disabled = true;
        } else {
            this.splitCooldown.textContent = '';
            this.splitButton.disabled = false;
        }
    }

    // 双指缩放
    startPinchZoom(e) {
        this.pinchActive = true;
        const touch1 = e.touches[0];
        const touch2 = e.touches[1];
        this.lastPinchDistance = this.getDistance(touch1, touch2);
        this.lastPinchTime = Date.now();
    }

    updatePinchZoom(e) {
        if (!this.pinchActive) return;

        const touch1 = e.touches[0];
        const touch2 = e.touches[1];
        const currentDistance = this.getDistance(touch1, touch2);

        const delta = (currentDistance - this.lastPinchDistance) * 0.005;
        if (game && game.camera) {
            game.camera.targetZoom = Math.max(0.3, Math.min(2, game.camera.targetZoom + delta));
        }

        this.lastPinchDistance = currentDistance;
    }

    getDistance(touch1, touch2) {
        const dx = touch2.clientX - touch1.clientX;
        const dy = touch2.clientY - touch1.clientY;
        return Math.sqrt(dx * dx + dy * dy);
    }

    destroy() {
        if (this.splitCooldownInterval) {
            clearInterval(this.splitCooldownInterval);
        }
    }
}

// 全局移动端控制器实例
let mobileControls = null;

// ==================== 游戏启动 ====================
window.onload = () => {
    // 注册界面和开始游戏界面默认隐藏，登录界面默认显示
    registerOverlay.classList.add('hidden');
    startGameOverlay.classList.add('hidden');

    // 初始化移动端控制器
    mobileControls = new MobileControls();
};

function restartGame() {
    if (game) {
        cancelAnimationFrame(game.animationId);
    }
    game = new Game();
}

function goToStartScreen() {
    if (game) {
        cancelAnimationFrame(game.animationId);
        game = null;
    }
    document.getElementById('gameOverOverlay').style.display = 'none';
    const currentUser = localStorage.getItem('currentUser');
    document.getElementById('welcomeUsername').textContent = `欢迎回来，${currentUser}！`;
    startGameOverlay.classList.remove('hidden');
}