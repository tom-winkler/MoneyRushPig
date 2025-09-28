class Game {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.score = 0;
        this.gameOver = false;
        this.coinsCollected = 0;  // Track coins collected this session
        this.userItems = [];      // Purchased items from shop
        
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
        
        // Setup audio
        this.setupAudio();
        
        // Event listeners
        this.setupEventListeners();
        
        // Start game loop
        this.spawnCoins();
        this.spawnObstacles();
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
        
        document.getElementById('saveCoinsButton').addEventListener('click', () => {
            this.saveCoins();
        });
    }
    
    spawnCoins() {
        if (this.coins.length < 5) {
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
        if (this.obstacles.length < 3) {
            this.obstacles.push({
                x: Math.random() * (this.canvas.width - 40),
                y: Math.random() * (this.canvas.height - 40),
                width: 40,
                height: 40,
                speedX: (Math.random() - 0.5) * 4,
                speedY: (Math.random() - 0.5) * 4
            });
        }
        setTimeout(() => this.spawnObstacles(), 2000);
    }
    
    update() {
        if (this.gameOver) return;
        
        // Move pig
        if (this.keys['ArrowLeft']) this.pig.x -= this.pig.speed;
        if (this.keys['ArrowRight']) this.pig.x += this.pig.speed;
        if (this.keys['ArrowUp']) this.pig.y -= this.pig.speed;
        if (this.keys['ArrowDown']) this.pig.y += this.pig.speed;
        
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
            obstacle.x += obstacle.speedX;
            obstacle.y += obstacle.speedY;
            
            // Bounce off walls
            if (obstacle.x <= 0 || obstacle.x >= this.canvas.width - obstacle.width) {
                obstacle.speedX *= -1;
            }
            if (obstacle.y <= 0 || obstacle.y >= this.canvas.height - obstacle.height) {
                obstacle.speedY *= -1;
            }
            
            // Check collision with pig
            if (this.checkCollision(this.pig, obstacle)) {
                this.endGame();
            }
        });
        
        // Check coin collisions
        this.coins = this.coins.filter(coin => {
            if (this.checkCollision(this.pig, coin)) {
                // Check for double coins ability
                const coinValue = this.hasAbility('2') ? 20 : 10;
                this.score += coinValue;
                this.coinsCollected += (coinValue / 10);  // Track actual coins collected
                document.getElementById('score').textContent = this.score;
                this.playCoinSound();
                return false;
            }
            return true;
        });
    }
    
    checkCollision(obj1, obj2) {
        return obj1.x < obj2.x + obj2.width &&
               obj1.x + obj1.width > obj2.x &&
               obj1.y < obj2.y + obj2.height &&
               obj1.y + obj1.height > obj2.y;
    }
    
    draw() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        // Draw pig
        this.ctx.drawImage(this.pigImg, this.pig.x, this.pig.y, this.pig.width, this.pig.height);
        
        // Draw coins
        this.coins.forEach(coin => {
            this.ctx.drawImage(this.coinImg, coin.x, coin.y, coin.width, coin.height);
        });
        
        // Draw obstacles
        this.obstacles.forEach(obstacle => {
            this.ctx.drawImage(this.obstacleImg, obstacle.x, obstacle.y, obstacle.width, obstacle.height);
        });
    }
    
    gameLoop() {
        this.update();
        this.draw();
        requestAnimationFrame(() => this.gameLoop());
    }
    
    endGame() {
        this.gameOver = true;
        document.getElementById('gameOver').style.display = 'block';
    }
    
    restartGame() {
        this.score = 0;
        document.getElementById('score').textContent = '0';
        this.gameOver = false;
        document.getElementById('gameOver').style.display = 'none';
        
        this.pig.x = this.canvas.width / 2;
        this.pig.y = this.canvas.height / 2;
        
        // Reset pig speed and reload items
        this.pig.speed = 5;
        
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
            
            // Apply any speed boost effects
            const speedBoost = this.userItems.find(item => item.type === 'boost');
            if (speedBoost) {
                this.pig.speed = Math.floor(this.pig.speed * parseFloat(speedBoost.effect));
            }
        } catch (error) {
            console.error('Error loading user items:', error);
        }
    }
    
    hasAbility(effectValue) {
        return this.userItems.some(item => item.type === 'ability' && item.effect === effectValue);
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