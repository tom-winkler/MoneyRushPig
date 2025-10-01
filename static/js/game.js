class Game {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.score = 0;
        this.gameOver = false;
        this.coinsCollected = 0;  // Track coins collected this session
        this.userItems = [];      // Purchased items from shop
        this.level = 1;           // Current level
        this.scoreToNextLevel = 100;  // Score needed for next level
        
        // Game objects
        this.pig = {
            x: this.canvas.width / 2,
            y: this.canvas.height / 2,
            width: 50,
            height: 50,
            speed: 5
        };
        
        this.coins = [];
        this.obstacles = [];
        this.keys = {};
        
        // Load images
        this.pigImg = new Image();
        this.coinImg = new Image();
        this.obstacleImg = new Image();
        
        this.pigImg.src = '/static/assets/pig.svg';
        this.coinImg.src = '/static/assets/coin.svg';
        this.obstacleImg.src = '/static/assets/obstacle.svg';
        
        // Current skin settings
        this.currentSkin = 'default';
        this.shieldActive = false;
        this.magnetActive = false;
        this.shieldHits = 0;  // Track shield usage
        this.invulnerableUntil = 0;  // Invulnerability timestamp
        this.magnetRange = 80;  // Default magnet range
        
        // Clone/Doppelgänger system
        this.clone = null;  // Will be created when clone ability is active
        this.cloneTrail = [];  // Trail of positions for clone to follow
        this.cloneActive = false;
        
        // Setup audio
        this.setupAudio();
        
        // Event listeners
        this.setupEventListeners();
        
        // Start game loop
        this.spawnCoins();
        this.spawnObstacles();
        
        // Load user items when game starts
        this.loadUserItems().then(() => {
            // Items are now loaded and applied
            console.log('User items loaded successfully');
        });
        
        this.gameLoop();

        // Touch control variables
        this.touchActive = false;
        this.touchTarget = { x: this.pig.x, y: this.pig.y };
    }
    
    setupAudio() {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        this.audioCtx = new AudioContext();
        
        // Coin collection sound
        this.coinSound = this.audioCtx.createOscillator();
        this.coinGain = this.audioCtx.createGain();
        this.coinSound.connect(this.coinGain);
        this.coinGain.connect(this.audioCtx.destination);
        this.coinGain.gain.value = 0;
    }
    
    playCoinSound() {
        const sound = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        
        sound.connect(gain);
        gain.connect(this.audioCtx.destination);
        
        sound.frequency.value = 800;
        gain.gain.value = 0.1;
        
        sound.start();
        sound.stop(this.audioCtx.currentTime + 0.1);
    }
    
    setupEventListeners() {
        window.addEventListener('keydown', (e) => {
            this.keys[e.key] = true;
        });
        
        window.addEventListener('keyup', (e) => {
            this.keys[e.key] = false;
        });
        
        this.canvas.addEventListener('touchstart', (e) => {
            e.preventDefault();
            this.touchActive = true;
            const touch = e.touches[0];
            const rect = this.canvas.getBoundingClientRect();
            this.touchTarget.x = ((touch.clientX - rect.left) / rect.width) * this.canvas.width;
            this.touchTarget.y = ((touch.clientY - rect.top) / rect.height) * this.canvas.height;
        });

        this.canvas.addEventListener('touchmove', (e) => {
            e.preventDefault();
            const touch = e.touches[0];
            const rect = this.canvas.getBoundingClientRect();
            this.touchTarget.x = ((touch.clientX - rect.left) / rect.width) * this.canvas.width;
            this.touchTarget.y = ((touch.clientY - rect.top) / rect.height) * this.canvas.height;
        });

        this.canvas.addEventListener('touchend', () => {
            this.touchActive = false;
        });

        document.getElementById('restartButton').addEventListener('click', () => {
            this.restartGame();
        });
        
        // Auto-save coins removed - coins are now automatically added during gameplay
    }
    
    spawnCoins() {
        // More coins available at higher levels
        const maxCoins = Math.min(5 + Math.floor(this.level / 3), 10);
        if (this.coins.length < maxCoins) {
            this.coins.push({
                x: Math.random() * (this.canvas.width - 30),
                y: Math.random() * (this.canvas.height - 30),
                width: 30,
                height: 30
            });
        }
        setTimeout(() => this.spawnCoins(), 1000);
    }
    
    spawnObstacles() {
        // Difficulty scaling: more obstacles and faster spawn rate at higher levels
        const maxObstacles = Math.min(3 + Math.floor(this.level / 2), 8);
        const spawnDelay = Math.max(2000 - (this.level * 100), 800);
        
        if (this.obstacles.length < maxObstacles) {
            // Faster obstacles at higher levels
            const baseSpeed = 2 + (this.level * 0.3);
            this.obstacles.push({
                x: Math.random() * (this.canvas.width - 40),
                y: Math.random() * (this.canvas.height - 40),
                width: 40,
                height: 40,
                speedX: (Math.random() - 0.5) * baseSpeed,
                speedY: (Math.random() - 0.5) * baseSpeed
            });
        }
        setTimeout(() => this.spawnObstacles(), spawnDelay);
    }
    
    update() {
        if (this.gameOver) return;
        
        // Move pig
        if (this.keys['ArrowLeft']) this.pig.x -= this.pig.speed;
        if (this.keys['ArrowRight']) this.pig.x += this.pig.speed;
        if (this.keys['ArrowUp']) this.pig.y -= this.pig.speed;
        if (this.keys['ArrowDown']) this.pig.y += this.pig.speed;
        
        // Update clone movement
        this.updateCloneMovement();
        
        // Handle touch movement
        if (this.touchActive) {
            const dx = this.touchTarget.x - (this.pig.x + this.pig.width/2);
            const dy = this.touchTarget.y - (this.pig.y + this.pig.height/2);
            const distance = Math.sqrt(dx * dx + dy * dy);

            if (distance > this.pig.speed) {
                this.pig.x += (dx / distance) * this.pig.speed;
                this.pig.y += (dy / distance) * this.pig.speed;
            } else {
                this.pig.x = this.touchTarget.x - this.pig.width/2;
                this.pig.y = this.touchTarget.y - this.pig.height/2;
            }
        }

        // Keep pig in bounds
        this.pig.x = Math.max(0, Math.min(this.canvas.width - this.pig.width, this.pig.x));
        this.pig.y = Math.max(0, Math.min(this.canvas.height - this.pig.height, this.pig.y));
        
        // Update obstacles
        this.obstacles.forEach(obstacle => {
            // Apply time effects on obstacle movement
            let currentSpeedX = obstacle.speedX;
            let currentSpeedY = obstacle.speedY;
            
            // Time stop freezes all obstacles
            if (this.timeStopActive) {
                currentSpeedX = 0;
                currentSpeedY = 0;
            }
            // Slowmo reduces obstacle speed by 70%
            else if (this.slowmoActive) {
                currentSpeedX *= 0.3;
                currentSpeedY *= 0.3;
            }
            
            obstacle.x += currentSpeedX;
            obstacle.y += currentSpeedY;
            
            // Bounce off walls (only if not frozen)
            if (!this.timeStopActive) {
                if (obstacle.x <= 0 || obstacle.x >= this.canvas.width - obstacle.width) {
                    obstacle.speedX *= -1;
                }
                if (obstacle.y <= 0 || obstacle.y >= this.canvas.height - obstacle.height) {
                    obstacle.speedY *= -1;
                }
            }
            
            // Check collision with pig (if not invulnerable)
            if (this.checkCollision(this.pig, obstacle) && Date.now() > this.invulnerableUntil) {
                
                // God mode makes you invulnerable
                if (this.godModeActive) {
                    return; // No collision damage in god mode
                }
                
                // Phase ability lets you walk through obstacles temporarily
                if (this.phaseActive && Math.random() < 0.5) {
                    return; // 50% chance to phase through
                }
                
                // Fire aura destroys obstacles
                if (this.fireAuraActive) {
                    const index = this.obstacles.indexOf(obstacle);
                    if (index > -1) {
                        this.obstacles.splice(index, 1);
                    }
                    return;
                }
                
                // Ice aura freezes obstacles
                if (this.iceAuraActive) {
                    obstacle.speedX = 0;
                    obstacle.speedY = 0;
                }
                
                // Tornado destroys obstacles
                if (this.tornadoActive) {
                    const index = this.obstacles.indexOf(obstacle);
                    if (index > -1) {
                        this.obstacles.splice(index, 1);
                    }
                    return;
                }
                
                // Jump ability - chance to jump over obstacles
                if (this.jumpActive && Math.random() < 0.3) {
                    return; // 30% chance to jump over
                }
                
                // Check for shield (enhanced shield can take more hits)
                const maxShieldHits = this.hasAbility('shield_pro') ? 5 : 2;
                if (this.shieldActive && this.shieldHits < maxShieldHits) {
                    this.shieldHits++;
                    this.invulnerableUntil = Date.now() + 2000; // 2 seconds invulnerability
                    
                    // Shield knockback effect
                    const knockbackDistance = 50;
                    const dx = this.pig.x - obstacle.x;
                    const dy = this.pig.y - obstacle.y;
                    const distance = Math.sqrt(dx * dx + dy * dy) || 1;
                    
                    this.pig.x += (dx / distance) * knockbackDistance;
                    this.pig.y += (dy / distance) * knockbackDistance;
                    
                    // Keep pig within bounds after knockback
                    this.pig.x = Math.max(0, Math.min(this.canvas.width - this.pig.width, this.pig.x));
                    this.pig.y = Math.max(0, Math.min(this.canvas.height - this.pig.height, this.pig.y));
                    
                    // Heal ability regenerates shield
                    if (this.healActive && Math.random() < 0.1) {
                        this.shieldHits = Math.max(0, this.shieldHits - 1);
                    }
                } else {
                    // Invisibility gives one last chance
                    if (this.invisibleActive && Math.random() < 0.3) {
                        this.invulnerableUntil = Date.now() + 3000; // 3 seconds invisibility
                        return;
                    }
                    
                    this.endGame();
                }
            }
        });
        
        // Check coin collisions (including magnet effect)
        this.coins = this.coins.filter(coin => {
            let collected = false;
            
            // Regular collision with main pig
            if (this.checkCollision(this.pig, coin)) {
                collected = true;
            }
            // Check collision with clone
            else if (this.clone && this.checkCollision(this.clone, coin)) {
                collected = true;
            }
            // Magnet effect - attract coins within larger radius
            else if (this.magnetActive) {
                const pigCenterX = this.pig.x + this.pig.width / 2;
                const pigCenterY = this.pig.y + this.pig.height / 2;
                const coinCenterX = coin.x + coin.width / 2;
                const coinCenterY = coin.y + coin.height / 2;
                const distance = Math.sqrt((pigCenterX - coinCenterX) ** 2 + (pigCenterY - coinCenterY) ** 2);
                
                if (distance < this.magnetRange) { // Magnet range (80 normal, 120 pro)
                    // Move coin towards pig
                    const dx = pigCenterX - coinCenterX;
                    const dy = pigCenterY - coinCenterY;
                    const moveSpeed = 3;
                    coin.x += (dx / distance) * moveSpeed;
                    coin.y += (dy / distance) * moveSpeed;
                    
                    // Check if close enough to collect
                    if (distance < 30) {
                        collected = true;
                    }
                }
            }
            
            if (collected) {
                // Check for coin multiplier abilities (stack them!)
                let coinValue = 10;
                let multiplier = 1;
                
                // Special star coin worth more
                if (coin.isStar) {
                    coinValue = 100; // Star coins worth 10x base
                }
                
                if (this.hasAbility('10')) {
                    multiplier *= 10; // Turbo-Münzen (10x)
                }
                if (this.hasAbility('5')) {
                    multiplier *= 5; // Mega-Münzen (5x)
                }
                if (this.hasAbility('2')) {
                    multiplier *= 2; // Doppelte Münzen (2x)
                }
                
                coinValue = coinValue * multiplier;
                this.score += coinValue;
                this.coinsCollected += (coinValue / 10);  // Track actual coins collected
                document.getElementById('score').textContent = this.score;
                document.getElementById('level').textContent = this.level;
                
                // Auto-add coins to balance
                this.autoSaveCoins();
                
                // Check for level progression
                this.checkLevelUp();
                
                this.playCoinSound();
                return false;
            }
            return true;
        });
        
        // Special ability effects
        this.updateSpecialAbilities();
    }
    
    updateSpecialAbilities() {
        // Coin rain spawns extra coins randomly
        if (this.coinRainActive && Math.random() < 0.08) { // 8% chance per frame when coin rain active
            if (this.coins.length < 15) { // Allow more coins during rain
                this.coins.push({
                    x: Math.random() * (this.canvas.width - 30),
                    y: Math.random() * (this.canvas.height - 30),
                    width: 30,
                    height: 30
                });
            }
        }
        
        // Lucky ability spawns random power-ups
        if (this.luckyActive && Math.random() < 0.001) { // 0.1% chance per frame
            this.score += 50; // Lucky bonus points
            document.getElementById('score').textContent = this.score;
        }
        
        // Star power spawns star coins worth more points
        if (this.starPowerActive && Math.random() < 0.02) { // 2% chance per frame
            if (this.coins.length < 12) {
                this.coins.push({
                    x: Math.random() * (this.canvas.width - 30),
                    y: Math.random() * (this.canvas.height - 30),
                    width: 30,
                    height: 30,
                    isStar: true // Special star coin
                });
            }
        }
        
        // Teleport ability - chance to teleport to coins
        if (this.teleportActive && this.coins.length > 0 && Math.random() < 0.005) {
            const randomCoin = this.coins[Math.floor(Math.random() * this.coins.length)];
            this.pig.x = randomCoin.x;
            this.pig.y = randomCoin.y;
        }
    }
    
    checkCollision(obj1, obj2) {
        return obj1.x < obj2.x + obj2.width &&
               obj1.x + obj1.width > obj2.x &&
               obj1.y < obj2.y + obj2.height &&
               obj1.y + obj1.height > obj2.y;
    }
    
    draw() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        // Draw pig with skin effects
        this.drawPig();
        
        // Draw clone if active
        if (this.clone) {
            this.drawClone();
        }
        
        // Draw coins with special effects
        this.coins.forEach(coin => {
            if (coin.isStar) {
                // Draw star coin with sparkle effect
                this.ctx.save();
                this.ctx.shadowColor = '#FFD700';
                this.ctx.shadowBlur = 15;
                this.ctx.drawImage(this.coinImg, coin.x, coin.y, coin.width, coin.height);
                
                // Add golden overlay
                this.ctx.fillStyle = 'rgba(255, 215, 0, 0.4)';
                this.ctx.fillRect(coin.x, coin.y, coin.width, coin.height);
                
                // Add star symbol
                this.ctx.fillStyle = '#FFFFFF';
                this.ctx.font = 'bold 20px Arial';
                this.ctx.textAlign = 'center';
                this.ctx.fillText('⭐', coin.x + coin.width/2, coin.y + coin.height/2 + 6);
                this.ctx.restore();
            } else {
                this.ctx.drawImage(this.coinImg, coin.x, coin.y, coin.width, coin.height);
            }
        });
        
        // Draw obstacles with danger range
        this.obstacles.forEach(obstacle => {
            // Draw danger range indicator first (behind obstacle)
            const centerX = obstacle.x + obstacle.width / 2;
            const centerY = obstacle.y + obstacle.height / 2;
            const dangerRange = Math.max(obstacle.width, obstacle.height) * 0.9; // Range indicator
            
            // Save canvas state
            this.ctx.save();
            
            // Draw range area (semi-transparent)
            this.ctx.globalAlpha = 0.15;
            this.ctx.fillStyle = '#ff6666';
            this.ctx.beginPath();
            this.ctx.arc(centerX, centerY, dangerRange, 0, Math.PI * 2);
            this.ctx.fill();
            
            // Draw range border (more visible)
            this.ctx.globalAlpha = 0.4;
            this.ctx.strokeStyle = '#ff4444';
            this.ctx.lineWidth = 2;
            this.ctx.setLineDash([5, 5]); // Dashed line
            this.ctx.beginPath();
            this.ctx.arc(centerX, centerY, dangerRange, 0, Math.PI * 2);
            this.ctx.stroke();
            this.ctx.setLineDash([]); // Reset dash
            
            // Restore canvas state
            this.ctx.restore();
            
            // Draw the actual obstacle on top
            this.ctx.drawImage(this.obstacleImg, obstacle.x, obstacle.y, obstacle.width, obstacle.height);
        });
    }
    
    drawClone() {
        const ctx = this.ctx;
        const clone = this.clone;
        
        // Save context for transformations
        ctx.save();
        
        // Make clone semi-transparent
        ctx.globalAlpha = clone.alpha;
        
        // Add blue tint to distinguish from main pig
        ctx.filter = 'hue-rotate(240deg) brightness(0.8)';
        
        // Draw the clone pig
        if (this.currentSkin === 'golden') {
            // Golden clone with blue tint
            ctx.fillStyle = '#4169E1'; // Royal blue instead of gold
            ctx.fillRect(clone.x, clone.y, clone.width, clone.height);
        } else if (this.currentSkin === 'rainbow') {
            // Rainbow clone with darker colors
            const gradient = ctx.createLinearGradient(clone.x, clone.y, clone.x + clone.width, clone.y + clone.height);
            gradient.addColorStop(0, '#1e3a8a');
            gradient.addColorStop(0.2, '#7c3aed');
            gradient.addColorStop(0.4, '#db2777');
            gradient.addColorStop(0.6, '#ea580c');
            gradient.addColorStop(0.8, '#ca8a04');
            gradient.addColorStop(1, '#16a34a');
            ctx.fillStyle = gradient;
            ctx.fillRect(clone.x, clone.y, clone.width, clone.height);
        } else {
            // Default clone - blue-tinted pig image
            ctx.drawImage(this.pigImg, clone.x, clone.y, clone.width, clone.height);
        }
        
        // Add clone indicator (small "C" text)
        ctx.globalAlpha = 0.8;
        ctx.filter = 'none';
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 12px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('C', clone.x + clone.width/2, clone.y - 5);
        
        // Restore context
        ctx.restore();
    }

    drawPig() {
        const ctx = this.ctx;
        const pig = this.pig;
        
        // Save context for transformations
        ctx.save();
        
        // Draw shield effect if active
        if (this.shieldActive) {
            ctx.strokeStyle = '#00ff00';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(pig.x + pig.width/2, pig.y + pig.height/2, pig.width/2 + 8, 0, Math.PI * 2);
            ctx.stroke();
        }
        
        // Draw aura effects BEFORE pig
        if (this.fireAuraActive) {
            ctx.shadowColor = '#FF4500';
            ctx.shadowBlur = 20;
            ctx.strokeStyle = '#FF6347';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(pig.x + pig.width/2, pig.y + pig.height/2, pig.width/2 + 15, 0, Math.PI * 2);
            ctx.stroke();
            ctx.shadowBlur = 0;
        }
        
        if (this.iceAuraActive) {
            ctx.shadowColor = '#87CEEB';
            ctx.shadowBlur = 20;
            ctx.strokeStyle = '#B0E0E6';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(pig.x + pig.width/2, pig.y + pig.height/2, pig.width/2 + 15, 0, Math.PI * 2);
            ctx.stroke();
            ctx.shadowBlur = 0;
        }
        
        // Draw god mode effect
        if (this.godModeActive) {
            const time = Date.now() / 1000;
            const alpha = Math.sin(time * 4) * 0.3 + 0.5; // Pulsing effect
            ctx.strokeStyle = `rgba(255, 215, 0, ${alpha})`;
            ctx.lineWidth = 6;
            ctx.beginPath();
            ctx.arc(pig.x + pig.width/2, pig.y + pig.height/2, pig.width/2 + 25, 0, Math.PI * 2);
            ctx.stroke();
        }
        
        // Draw rainbow trail effect
        if (this.rainbowActive) {
            const time = Date.now() / 500;
            for (let i = 0; i < 3; i++) {
                const radius = pig.width/2 + 10 + (i * 5);
                const hue = (time * 50 + i * 120) % 360;
                ctx.strokeStyle = `hsla(${hue}, 100%, 50%, 0.3)`;
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(pig.x + pig.width/2, pig.y + pig.height/2, radius, 0, Math.PI * 2);
                ctx.stroke();
            }
        }
        
        // Draw invulnerability effect
        if (Date.now() < this.invulnerableUntil) {
            const alpha = Math.sin(Date.now() / 100) * 0.5 + 0.5; // Flashing effect
            ctx.fillStyle = `rgba(255, 255, 0, ${alpha * 0.3})`;
            ctx.fillRect(pig.x, pig.y, pig.width, pig.height);
        }
        
        // Apply skin-specific rendering
        switch (this.currentSkin) {
            case 'golden':
                // Golden pig - add golden glow
                ctx.shadowColor = '#ffd700';
                ctx.shadowBlur = 10;
                ctx.drawImage(this.pigImg, pig.x, pig.y, pig.width, pig.height);
                ctx.shadowBlur = 0;
                // Add golden overlay
                ctx.fillStyle = 'rgba(255, 215, 0, 0.3)';
                ctx.fillRect(pig.x, pig.y, pig.width, pig.height);
                break;
                
            case 'rainbow':
                // Rainbow pig - create colorful effect
                const gradient = ctx.createLinearGradient(pig.x, pig.y, pig.x + pig.width, pig.y + pig.height);
                gradient.addColorStop(0, 'red');
                gradient.addColorStop(0.16, 'orange');
                gradient.addColorStop(0.33, 'yellow');
                gradient.addColorStop(0.5, 'green');
                gradient.addColorStop(0.66, 'blue');
                gradient.addColorStop(0.83, 'indigo');
                gradient.addColorStop(1, 'violet');
                
                ctx.drawImage(this.pigImg, pig.x, pig.y, pig.width, pig.height);
                ctx.fillStyle = gradient;
                ctx.globalCompositeOperation = 'multiply';
                ctx.fillRect(pig.x, pig.y, pig.width, pig.height);
                ctx.globalCompositeOperation = 'source-over';
                break;
                
            case 'ninja':
                // Ninja pig - dark with purple accents
                ctx.drawImage(this.pigImg, pig.x, pig.y, pig.width, pig.height);
                ctx.fillStyle = 'rgba(75, 0, 130, 0.4)';
                ctx.fillRect(pig.x, pig.y, pig.width, pig.height);
                break;
                
            case 'robot':
                // Robot pig - metallic effect
                ctx.drawImage(this.pigImg, pig.x, pig.y, pig.width, pig.height);
                ctx.fillStyle = 'rgba(192, 192, 192, 0.4)';
                ctx.fillRect(pig.x, pig.y, pig.width, pig.height);
                // Add circuit pattern
                ctx.strokeStyle = '#00ffff';
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(pig.x + 10, pig.y + 15);
                ctx.lineTo(pig.x + 40, pig.y + 15);
                ctx.moveTo(pig.x + 10, pig.y + 35);
                ctx.lineTo(pig.x + 40, pig.y + 35);
                ctx.stroke();
                break;
                
            case 'pirate':
                // Pirate pig - dark with red bandana
                ctx.drawImage(this.pigImg, pig.x, pig.y, pig.width, pig.height);
                ctx.fillStyle = 'rgba(139, 69, 19, 0.4)';
                ctx.fillRect(pig.x, pig.y, pig.width, pig.height);
                // Add eye patch
                ctx.fillStyle = 'black';
                ctx.beginPath();
                ctx.arc(pig.x + 35, pig.y + 20, 8, 0, Math.PI * 2);
                ctx.fill();
                break;
                
            case 'alien':
                // Alien pig - green with glowing effect
                ctx.drawImage(this.pigImg, pig.x, pig.y, pig.width, pig.height);
                ctx.fillStyle = 'rgba(0, 255, 0, 0.3)';
                ctx.fillRect(pig.x, pig.y, pig.width, pig.height);
                // Add glowing antennae
                ctx.strokeStyle = '#00ff00';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(pig.x + 15, pig.y + 5);
                ctx.lineTo(pig.x + 12, pig.y - 5);
                ctx.moveTo(pig.x + 35, pig.y + 5);
                ctx.lineTo(pig.x + 38, pig.y - 5);
                ctx.stroke();
                break;
                
            case 'vampire':
                // Vampire pig - dark purple with cape effect
                ctx.drawImage(this.pigImg, pig.x, pig.y, pig.width, pig.height);
                ctx.fillStyle = 'rgba(128, 0, 128, 0.4)';
                ctx.fillRect(pig.x, pig.y, pig.width, pig.height);
                // Add cape
                ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
                ctx.beginPath();
                ctx.arc(pig.x + pig.width/2, pig.y + pig.height, pig.width/2 + 10, Math.PI, 0);
                ctx.fill();
                break;
                
            case 'fire':
                // Fire pig - red with flame particles
                ctx.drawImage(this.pigImg, pig.x, pig.y, pig.width, pig.height);
                ctx.fillStyle = 'rgba(255, 69, 0, 0.4)';
                ctx.fillRect(pig.x, pig.y, pig.width, pig.height);
                // Add flame effect
                const time = Date.now() / 100;
                for (let i = 0; i < 5; i++) {
                    const flameX = pig.x + Math.random() * pig.width;
                    const flameY = pig.y + pig.height + Math.sin(time + i) * 10;
                    ctx.fillStyle = i % 2 ? '#ff4500' : '#ff6347';
                    ctx.beginPath();
                    ctx.arc(flameX, flameY, 3, 0, Math.PI * 2);
                    ctx.fill();
                }
                break;
                
            case 'ice':
                // Ice pig - blue with crystal effect
                ctx.drawImage(this.pigImg, pig.x, pig.y, pig.width, pig.height);
                ctx.fillStyle = 'rgba(173, 216, 230, 0.4)';
                ctx.fillRect(pig.x, pig.y, pig.width, pig.height);
                // Add ice crystals
                ctx.strokeStyle = '#87ceeb';
                ctx.lineWidth = 2;
                for (let i = 0; i < 3; i++) {
                    const crystalX = pig.x + 10 + i * 15;
                    const crystalY = pig.y + 10;
                    ctx.beginPath();
                    ctx.moveTo(crystalX, crystalY);
                    ctx.lineTo(crystalX + 5, crystalY - 8);
                    ctx.lineTo(crystalX + 10, crystalY);
                    ctx.stroke();
                }
                break;
                
            case 'ninja':
                // Ninja pig - dark with stealth effect
                ctx.drawImage(this.pigImg, pig.x, pig.y, pig.width, pig.height);
                ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
                ctx.fillRect(pig.x, pig.y, pig.width, pig.height);
                break;
                
            case 'zombie':
                // Zombie pig - green and decaying
                ctx.drawImage(this.pigImg, pig.x, pig.y, pig.width, pig.height);
                ctx.fillStyle = 'rgba(0, 128, 0, 0.5)';
                ctx.fillRect(pig.x, pig.y, pig.width, pig.height);
                break;
                
            case 'astronaut':
                // Astronaut pig - white with helmet reflection
                ctx.drawImage(this.pigImg, pig.x, pig.y, pig.width, pig.height);
                ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
                ctx.fillRect(pig.x, pig.y, pig.width, pig.height);
                // Helmet reflection
                ctx.fillStyle = 'rgba(173, 216, 230, 0.6)';
                ctx.beginPath();
                ctx.arc(pig.x + pig.width/2, pig.y + pig.height/3, 15, 0, Math.PI * 2);
                ctx.fill();
                break;
                
            case 'viking':
                // Viking pig - brown with horned helmet
                ctx.drawImage(this.pigImg, pig.x, pig.y, pig.width, pig.height);
                ctx.fillStyle = 'rgba(139, 69, 19, 0.5)';
                ctx.fillRect(pig.x, pig.y, pig.width, pig.height);
                // Horns
                ctx.fillStyle = '#8B4513';
                ctx.beginPath();
                ctx.arc(pig.x + 10, pig.y + 5, 4, 0, Math.PI * 2);
                ctx.arc(pig.x + pig.width - 10, pig.y + 5, 4, 0, Math.PI * 2);
                ctx.fill();
                break;
                
            case 'angel':
                // Angel pig - white with golden halo
                ctx.drawImage(this.pigImg, pig.x, pig.y, pig.width, pig.height);
                ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
                ctx.fillRect(pig.x, pig.y, pig.width, pig.height);
                // Halo
                ctx.strokeStyle = '#FFD700';
                ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.arc(pig.x + pig.width/2, pig.y - 5, 20, 0, Math.PI * 2);
                ctx.stroke();
                break;
                
            case 'devil':
                // Devil pig - red with horns
                ctx.drawImage(this.pigImg, pig.x, pig.y, pig.width, pig.height);
                ctx.fillStyle = 'rgba(255, 0, 0, 0.4)';
                ctx.fillRect(pig.x, pig.y, pig.width, pig.height);
                // Devil horns
                ctx.fillStyle = '#8B0000';
                ctx.beginPath();
                ctx.moveTo(pig.x + 12, pig.y + 5);
                ctx.lineTo(pig.x + 8, pig.y - 8);
                ctx.lineTo(pig.x + 16, pig.y + 2);
                ctx.fill();
                ctx.beginPath();
                ctx.moveTo(pig.x + pig.width - 12, pig.y + 5);
                ctx.lineTo(pig.x + pig.width - 8, pig.y - 8);
                ctx.lineTo(pig.x + pig.width - 16, pig.y + 2);
                ctx.fill();
                break;
                
            case 'cowboy':
                // Cowboy pig - brown with hat
                ctx.drawImage(this.pigImg, pig.x, pig.y, pig.width, pig.height);
                ctx.fillStyle = 'rgba(139, 69, 19, 0.4)';
                ctx.fillRect(pig.x, pig.y, pig.width, pig.height);
                // Cowboy hat
                ctx.fillStyle = '#8B4513';
                ctx.fillRect(pig.x + 5, pig.y - 5, pig.width - 10, 8);
                break;
                
            case 'detective':
                // Detective pig - gray with magnifying glass effect
                ctx.drawImage(this.pigImg, pig.x, pig.y, pig.width, pig.height);
                ctx.fillStyle = 'rgba(128, 128, 128, 0.4)';
                ctx.fillRect(pig.x, pig.y, pig.width, pig.height);
                // Magnifying glass
                ctx.strokeStyle = '#C0C0C0';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(pig.x + pig.width + 5, pig.y + pig.height/2, 8, 0, Math.PI * 2);
                ctx.stroke();
                break;
                
            case 'superhero':
                // Superhero pig - cape effect
                ctx.drawImage(this.pigImg, pig.x, pig.y, pig.width, pig.height);
                ctx.fillStyle = 'rgba(0, 0, 255, 0.4)';
                ctx.fillRect(pig.x, pig.y, pig.width, pig.height);
                // Cape
                ctx.fillStyle = 'rgba(255, 0, 0, 0.6)';
                ctx.beginPath();
                ctx.moveTo(pig.x - 5, pig.y + 10);
                ctx.lineTo(pig.x - 15, pig.y + pig.height + 10);
                ctx.lineTo(pig.x + 5, pig.y + pig.height + 5);
                ctx.fill();
                break;
                
            default:
                // Default pig
                ctx.drawImage(this.pigImg, pig.x, pig.y, pig.width, pig.height);
                break;
        }
        
        // Draw magnet effect if active
        if (this.magnetActive) {
            ctx.strokeStyle = '#ff6600';
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 5]);
            ctx.beginPath();
            ctx.arc(pig.x + pig.width/2, pig.y + pig.height/2, pig.width + 20, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
        }
        
        // Restore context
        ctx.restore();
    }
    
    checkLevelUp() {
        const newLevel = Math.floor(this.score / this.scoreToNextLevel) + 1;
        if (newLevel > this.level) {
            this.level = newLevel;
            this.showLevelUpMessage();
        }
    }
    
    showLevelUpMessage() {
        // Create temporary level up message
        const levelUpDiv = document.createElement('div');
        levelUpDiv.style.position = 'absolute';
        levelUpDiv.style.top = '50%';
        levelUpDiv.style.left = '50%';
        levelUpDiv.style.transform = 'translate(-50%, -50%)';
        levelUpDiv.style.fontSize = '24px';
        levelUpDiv.style.fontWeight = 'bold';
        levelUpDiv.style.color = '#ffff00';
        levelUpDiv.style.backgroundColor = 'rgba(0, 0, 0, 0.8)';
        levelUpDiv.style.padding = '10px';
        levelUpDiv.style.borderRadius = '10px';
        levelUpDiv.style.zIndex = '1000';
        levelUpDiv.textContent = `Level ${this.level}!`;
        
        document.body.appendChild(levelUpDiv);
        
        // Remove after 2 seconds
        setTimeout(() => {
            document.body.removeChild(levelUpDiv);
        }, 2000);
    }
    
    async saveHighscore() {
        try {
            const response = await fetch('/save_highscore', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    score: this.score,
                    level: this.level
                })
            });
            
            const data = await response.json();
            if (data.saved) {
                const message = `Highscore gespeichert!\nDeine beste Punktzahl: ${data.personal_best}\nGlobaler Rang: #${data.rank}`;
                alert(message);
            }
        } catch (error) {
            console.error('Error saving highscore:', error);
        }
    }
    
    gameLoop() {
        this.update();
        this.draw();
        requestAnimationFrame(() => this.gameLoop());
    }
    
    endGame() {
        this.gameOver = true;
        document.getElementById('gameOver').style.display = 'block';
        
        // Save highscore when game ends
        this.saveHighscore();
    }
    
    restartGame() {
        this.score = 0;
        this.level = 1;
        document.getElementById('score').textContent = '0';
        document.getElementById('level').textContent = '1';
        this.gameOver = false;
        document.getElementById('gameOver').style.display = 'none';
        
        this.pig.x = this.canvas.width / 2;
        this.pig.y = this.canvas.height / 2;
        
        // Reset pig speed and reload items
        this.pig.speed = 5;
        this.invulnerableUntil = 0;
        
        this.coins = [];
        this.obstacles = [];
        
        this.spawnCoins();
        this.spawnObstacles();
        
        // Load user items when game starts
        this.loadUserItems();
    }
    
    async loadUserItems() {
        try {
            const response = await fetch('/get_user_items');
            const data = await response.json();
            this.userItems = data.items || [];
            
            // Update balance display if available
            if (data.balance !== undefined) {
                const balanceElement = document.getElementById('balance');
                if (balanceElement) {
                    balanceElement.textContent = data.balance.toLocaleString('de-DE');
                }
            }
            
            // Apply all speed boost effects (stack them!)
            let speedMultiplier = 1;
            this.userItems.filter(item => item.type === 'boost').forEach(boost => {
                speedMultiplier *= parseFloat(boost.effect);
            });
            this.pig.speed = Math.floor(5 * speedMultiplier); // Base speed 5
            
            // Check for skin items
            const skinItem = this.userItems.find(item => item.type === 'skin');
            if (skinItem) {
                this.currentSkin = skinItem.effect;
            }
            
            // Check for abilities - multiple can be active
            this.shieldActive = this.hasAbility('shield') || this.hasAbility('shield_pro');
            this.magnetActive = this.hasAbility('magnet') || this.hasAbility('magnet_pro') || this.hasAbility('magnet_max');
            this.godModeActive = this.hasAbility('god_mode');
            this.timeStopActive = this.hasAbility('time_stop');
            this.jumpActive = this.hasAbility('jump');
            this.healActive = this.hasAbility('heal');
            this.phaseActive = this.hasAbility('phase');
            this.giantActive = this.hasAbility('giant');
            this.miniActive = this.hasAbility('mini');
            this.fireAuraActive = this.hasAbility('fire_aura');
            this.iceAuraActive = this.hasAbility('ice_aura');
            this.invisibleActive = this.hasAbility('invisible');
            this.tornadoActive = this.hasAbility('tornado');
            this.cloneActive = this.hasAbility('clone');
            this.rainbowActive = this.hasAbility('rainbow');
            this.starPowerActive = this.hasAbility('star_power');
            this.coinRainActive = this.hasAbility('coin_rain');
            this.slowmoActive = this.hasAbility('slowmo');
            this.luckyActive = this.hasAbility('lucky');
            this.teleportActive = this.hasAbility('teleport');
            
            // Create or remove clone based on ability
            this.updateClone();
            
            // Update pig size based on mini/giant abilities
            this.updatePigSize();
            
            this.shieldHits = 0;  // Reset shield hits when loading items
            
            // Enhanced magnet range based on magnet type
            if (this.hasAbility('magnet_max')) {
                this.magnetRange = 200; // Pulls all coins on screen
            } else if (this.hasAbility('magnet_pro')) {
                this.magnetRange = 120; // Pro version
            } else if (this.hasAbility('magnet')) {
                this.magnetRange = 80; // Normal version
            } else {
                this.magnetRange = 0;
            }
        } catch (error) {
            console.error('Error loading user items:', error);
        }
    }
    
    hasAbility(effectValue) {
        return this.userItems.some(item => item.type === 'ability' && item.effect === effectValue);
    }
    
    updateClone() {
        if (this.cloneActive && !this.clone) {
            // Create clone when ability becomes active
            this.clone = {
                x: this.pig.x - 60,  // Start behind the main pig
                y: this.pig.y,
                width: this.pig.width,
                height: this.pig.height,
                targetX: this.pig.x,
                targetY: this.pig.y,
                alpha: 0.7  // Semi-transparent
            };
            this.cloneTrail = [];  // Reset trail
        } else if (!this.cloneActive && this.clone) {
            // Remove clone when ability is disabled
            this.clone = null;
            this.cloneTrail = [];
        }
    }
    
    updateCloneMovement() {
        if (!this.clone) return;
        
        // Add current pig position to trail
        this.cloneTrail.push({ x: this.pig.x, y: this.pig.y, timestamp: Date.now() });
        
        // Keep trail length reasonable (30 positions max)
        if (this.cloneTrail.length > 30) {
            this.cloneTrail.shift();
        }
        
        // Clone follows trail with delay (follow position from 15 frames ago)
        if (this.cloneTrail.length > 15) {
            const targetPos = this.cloneTrail[this.cloneTrail.length - 15];
            
            // Smooth movement towards target
            const dx = targetPos.x - this.clone.x;
            const dy = targetPos.y - this.clone.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            
            if (distance > 2) {
                const speed = Math.min(4, distance * 0.1);
                this.clone.x += (dx / distance) * speed;
                this.clone.y += (dy / distance) * speed;
            }
        }
        
        // Keep clone within bounds
        this.clone.x = Math.max(0, Math.min(this.canvas.width - this.clone.width, this.clone.x));
        this.clone.y = Math.max(0, Math.min(this.canvas.height - this.clone.height, this.clone.y));
    }
    
    updatePigSize() {
        // Reset to base size first
        const baseWidth = 50;
        const baseHeight = 50;
        
        if (this.giantActive) {
            // Giant mode - double size
            this.pig.width = baseWidth * 2;
            this.pig.height = baseHeight * 2;
        } else if (this.miniActive) {
            // Mini mode - half size
            this.pig.width = baseWidth * 0.5;
            this.pig.height = baseHeight * 0.5;
        } else {
            // Normal size
            this.pig.width = baseWidth;
            this.pig.height = baseHeight;
        }
        
        // Update clone size to match if it exists
        if (this.clone) {
            this.clone.width = this.pig.width;
            this.clone.height = this.pig.height;
        }
    }
    
    async autoSaveCoins() {
        // Auto-save coins during gameplay (rate limited)
        const now = Date.now();
        if (!this.lastCoinSave || now - this.lastCoinSave > 2000) { // Rate limit to once per 2 seconds
            this.lastCoinSave = now;
            const coinsToSave = Math.floor(this.coinsCollected);
            if (coinsToSave > 0) {
                try {
                    const response = await fetch('/add_coins', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                        },
                        body: JSON.stringify({
                            coins: coinsToSave
                        })
                    });
                    
                    const data = await response.json();
                    if (data.balance !== undefined) {
                        document.getElementById('balance').textContent = data.balance;
                        this.coinsCollected = 0; // Reset collected coins counter
                    }
                } catch (error) {
                    console.error('Error auto-saving coins:', error);
                }
            }
        }
    }
    
    async saveCoins() {
        if (this.coinsCollected === 0) {
            alert('Du hast noch keine Münzen gesammelt!');
            return;
        }
        
        try {
            const response = await fetch('/add_coins', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    coins: this.coinsCollected
                })
            });
            
            const data = await response.json();
            if (data.error) {
                alert('Fehler beim Speichern: ' + data.error);
            } else {
                document.getElementById('balance').textContent = data.balance;
                alert(`${this.coinsCollected} Münzen gespeichert! Neue Balance: ${data.balance} 🪙`);
                this.coinsCollected = 0;  // Reset collected coins
            }
        } catch (error) {
            console.error('Error saving coins:', error);
            alert('Es gab einen Fehler beim Speichern der Münzen.');
        }
    }
}

// Start the game when the page loads
window.addEventListener('load', () => {
    new Game();
});