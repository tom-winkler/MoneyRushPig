# Referenced from python_database integration
import os
from flask import Flask, render_template, session, request, redirect, url_for, jsonify
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy.orm import DeclarativeBase
import logging
import uuid

# Configure logging
logging.basicConfig(level=logging.DEBUG)

class Base(DeclarativeBase):
    pass

db = SQLAlchemy(model_class=Base)
# create the app
app = Flask(__name__)
# setup a secret key, required by sessions
app.secret_key = os.environ.get("SESSION_SECRET")
# configure the database, relative to the app instance folder
app.config["SQLALCHEMY_DATABASE_URI"] = os.environ.get("DATABASE_URL")
app.config["SQLALCHEMY_ENGINE_OPTIONS"] = {
    "pool_recycle": 300,
    "pool_pre_ping": True,
}
# initialize the app with the extension, flask-sqlalchemy >= 3.0.x
db.init_app(app)

import models

# Initialize models with database
User = models.create_user_model(db)
ShopItem = models.create_shop_item_model(db)
Purchase = models.create_purchase_model(db)
Highscore = models.create_highscore_model(db)
EquippedItem = models.create_equipped_item_model(db)

# Set models in the models module for importing
models.User = User
models.ShopItem = ShopItem
models.Purchase = Purchase
models.Highscore = Highscore
models.EquippedItem = EquippedItem

with app.app_context():
    # Make sure to import the models here or their tables won't be created
    db.create_all()

@app.route('/')
def index():
    # Create or get user session
    if 'user_id' not in session:
        session['user_id'] = str(uuid.uuid4())
        # Create new user in database
        user = User(id=session['user_id'], balance=0)
        db.session.add(user)
        db.session.commit()
    
    user = db.session.get(User, session['user_id'])
    
    # Get top 5 highscores for display
    top_scores = db.session.query(Highscore).order_by(Highscore.score.desc()).limit(5).all()
    
    return render_template('index.html', 
                         user_balance=user.balance if user else 0,
                         top_scores=top_scores)

@app.route('/add_coins', methods=['POST'])
def add_coins():
    """API endpoint to add coins when player collects them in game"""
    if 'user_id' not in session:
        return jsonify({'error': 'No user session'}), 400
    
    # Rate limiting: Only allow one coin save per 10 seconds per session
    import time
    current_time = time.time()
    last_save_key = f'last_coin_save_{session["user_id"]}'
    
    if last_save_key in session:
        time_since_last = current_time - session[last_save_key]
        if time_since_last < 10:  # 10 second cooldown
            return jsonify({'error': 'Please wait before saving coins again'}), 429
    
    try:
        coins_earned = int(request.json.get('coins', 0))
        # Security validation: limit coins per request and ensure positive
        if coins_earned < 0:
            return jsonify({'error': 'Invalid coin amount'}), 400
        if coins_earned > 50:  # Reduced to 50 coins per save to prevent abuse
            return jsonify({'error': 'Too many coins per request'}), 400
            
        user = db.session.get(User, session['user_id'])
        if user:
            user.balance += coins_earned
            session[last_save_key] = current_time  # Update last save time
            db.session.commit()
            return jsonify({'balance': user.balance})
        return jsonify({'error': 'User not found'}), 404
    except (ValueError, TypeError):
        return jsonify({'error': 'Invalid input'}), 400

@app.route('/shop')
def shop():
    if 'user_id' not in session:
        return redirect(url_for('index'))
    
    user = db.session.get(User, session['user_id'])
    items = ShopItem.query.all()
    purchased_items = [p.item_id for p in Purchase.query.filter_by(user_id=session['user_id']).all()]
    
    return render_template('shop.html', 
                         user_balance=user.balance if user else 0, 
                         items=items, 
                         purchased_items=purchased_items)

@app.route('/buy_item', methods=['POST'])
def buy_item():
    if 'user_id' not in session:
        return jsonify({'error': 'No user session'}), 400
    
    try:
        item_id = int(request.json.get('item_id'))
    except (ValueError, TypeError):
        return jsonify({'error': 'Invalid item ID'}), 400
    user = db.session.get(User, session['user_id'])
    item = db.session.get(ShopItem, item_id)
    
    if not user or not item:
        return jsonify({'error': 'User or item not found'}), 404
    
    # Check if already purchased
    existing_purchase = Purchase.query.filter_by(user_id=session['user_id'], item_id=item_id).first()
    if existing_purchase:
        return jsonify({'error': 'Item already purchased'}), 400
    
    if user.balance < item.price:
        return jsonify({'error': 'Insufficient coins'}), 400
    
    # Make purchase
    user.balance -= item.price
    purchase = Purchase(user_id=session['user_id'], item_id=item_id)
    db.session.add(purchase)
    db.session.commit()
    
    return jsonify({'balance': user.balance, 'message': 'Item purchased successfully'})

@app.route('/get_user_items')
def get_user_items():
    """API endpoint to get user's equipped items for the game"""
    if 'user_id' not in session:
        return jsonify({'items': [], 'balance': 0})
    
    # Get user balance
    user = db.session.get(User, session['user_id'])
    balance = user.balance if user else 0
    
    # Get equipped items only
    equipped = db.session.query(EquippedItem, ShopItem).join(ShopItem).filter(EquippedItem.user_id == session['user_id']).all()
    items = [{
        'id': item.id,
        'name': item.name,
        'type': item.item_type,
        'effect': item.effect_value
    } for _, item in equipped]
    
    return jsonify({'items': items, 'balance': balance})

@app.route('/equip_item', methods=['POST'])
def equip_item():
    """API endpoint to equip an item"""
    if 'user_id' not in session:
        return jsonify({'error': 'No user session'}), 400
    
    try:
        item_id = int(request.json.get('item_id'))
    except (ValueError, TypeError):
        return jsonify({'error': 'Invalid item ID'}), 400
        
    # Check if user owns this item
    purchase = Purchase.query.filter_by(user_id=session['user_id'], item_id=item_id).first()
    if not purchase:
        return jsonify({'error': 'Item not owned'}), 400
    
    item = db.session.get(ShopItem, item_id)
    if not item:
        return jsonify({'error': 'Item not found'}), 404
    
    # For skins only, unequip other skins (but allow multiple abilities and boosts)
    if item.item_type == 'skin':
        # Remove existing equipped skins
        existing = db.session.query(EquippedItem).join(ShopItem).filter(
            EquippedItem.user_id == session['user_id'],
            ShopItem.item_type == 'skin'
        ).all()
        for eq in existing:
            db.session.delete(eq)
    
    # Check if already equipped
    existing_eq = EquippedItem.query.filter_by(user_id=session['user_id'], item_id=item_id).first()
    if not existing_eq:
        # Equip the item
        equipped_item = EquippedItem(user_id=session['user_id'], item_id=item_id)
        db.session.add(equipped_item)
        db.session.commit()
        return jsonify({'equipped': True, 'message': f'{item.name} ausgerüstet!'})
    else:
        return jsonify({'error': 'Item already equipped'}), 400

@app.route('/unequip_item', methods=['POST'])
def unequip_item():
    """API endpoint to unequip an item"""
    if 'user_id' not in session:
        return jsonify({'error': 'No user session'}), 400
    
    try:
        item_id = int(request.json.get('item_id'))
    except (ValueError, TypeError):
        return jsonify({'error': 'Invalid item ID'}), 400
        
    # Find equipped item
    equipped_item = EquippedItem.query.filter_by(user_id=session['user_id'], item_id=item_id).first()
    if equipped_item:
        item = db.session.get(ShopItem, item_id)
        db.session.delete(equipped_item)
        db.session.commit()
        return jsonify({'unequipped': True, 'message': f'{item.name} abgelegt!'})
    else:
        return jsonify({'error': 'Item not equipped'}), 400

@app.route('/inventory')
def inventory():
    """Show user's inventory with equip/unequip options"""
    if 'user_id' not in session:
        return redirect(url_for('index'))
    
    user = db.session.get(User, session['user_id'])
    
    # Get all purchased items
    purchases = db.session.query(Purchase, ShopItem).join(ShopItem).filter(Purchase.user_id == session['user_id']).all()
    
    # Get equipped items
    equipped_items = [eq.item_id for eq in EquippedItem.query.filter_by(user_id=session['user_id']).all()]
    
    return render_template('inventory.html', 
                         user_balance=user.balance if user else 0,
                         purchases=purchases,
                         equipped_items=equipped_items)

@app.route('/save_highscore', methods=['POST'])
def save_highscore():
    """API endpoint to save a new highscore"""
    if 'user_id' not in session:
        return jsonify({'error': 'No user session'}), 400
    
    try:
        score = int(request.json.get('score', 0))
        level = int(request.json.get('level', 1))
        
        # Validation
        if score < 0 or level < 1:
            return jsonify({'error': 'Invalid score or level'}), 400
        if score > 999999:  # Reasonable upper limit
            return jsonify({'error': 'Score too high'}), 400
            
        user = db.session.get(User, session['user_id'])
        if not user:
            return jsonify({'error': 'User not found'}), 404
            
        # Save highscore
        highscore = Highscore(user_id=session['user_id'], score=score, level=level)
        db.session.add(highscore)
        db.session.commit()
        
        # Get user's best score and global rank
        user_best = db.session.query(Highscore).filter_by(user_id=session['user_id']).order_by(Highscore.score.desc()).first()
        
        # Count how many scores are higher (to get rank)
        rank = db.session.query(Highscore).filter(Highscore.score > score).count() + 1
        
        return jsonify({
            'saved': True,
            'personal_best': user_best.score if user_best else score,
            'rank': rank
        })
        
    except (ValueError, TypeError):
        return jsonify({'error': 'Invalid input'}), 400

@app.route('/get_highscores')
def get_highscores():
    """API endpoint to get highscores"""
    top_scores = db.session.query(Highscore).order_by(Highscore.score.desc()).limit(10).all()
    
    scores_data = [{
        'score': score.score,
        'level': score.level,
        'date': score.created_at.strftime('%d.%m.%Y')
    } for score in top_scores]
    
    return jsonify({'highscores': scores_data})

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000, debug=True)
