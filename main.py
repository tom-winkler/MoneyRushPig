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

# Set models in the models module for importing
models.User = User
models.ShopItem = ShopItem
models.Purchase = Purchase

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
    return render_template('index.html', user_balance=user.balance if user else 0)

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
    """API endpoint to get user's purchased items for the game"""
    if 'user_id' not in session:
        return jsonify({'items': []})
    
    purchases = db.session.query(Purchase, ShopItem).join(ShopItem).filter(Purchase.user_id == session['user_id']).all()
    items = [{
        'id': item.id,
        'name': item.name,
        'type': item.item_type,
        'effect': item.effect_value
    } for _, item in purchases]
    
    return jsonify({'items': items})

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000, debug=True)
