# Referenced from python_database integration
from datetime import datetime
from flask_sqlalchemy import SQLAlchemy

# Import the db instance that will be created in main.py
def init_models(database):
    """Initialize models with the database instance"""
    global db
    db = database
    return User, ShopItem, Purchase

# Define models as functions that will be called after db is initialized
def create_user_model(db):
    class User(db.Model):
        __tablename__ = 'users'
        
        id = db.Column(db.String(36), primary_key=True)  # UUID string
        balance = db.Column(db.BigInteger, default=0, nullable=False)
        created_at = db.Column(db.DateTime, default=datetime.utcnow)
        
        # Relationship to purchases
        purchases = db.relationship('Purchase', backref='user', lazy=True)
    return User

def create_shop_item_model(db):
    class ShopItem(db.Model):
        __tablename__ = 'shop_items'
        
        id = db.Column(db.Integer, primary_key=True)
        name = db.Column(db.String(100), nullable=False)
        description = db.Column(db.Text)
        price = db.Column(db.Integer, nullable=False)
        item_type = db.Column(db.String(50), nullable=False)  # 'skin', 'boost', 'ability'
        effect_value = db.Column(db.String(100))  # JSON string or value for the effect
        icon = db.Column(db.String(100))  # Icon filename or class
        available = db.Column(db.Boolean, default=True)
        
        # Relationship to purchases
        purchases = db.relationship('Purchase', backref='item', lazy=True)
    return ShopItem

def create_purchase_model(db):
    class Purchase(db.Model):
        __tablename__ = 'purchases'
        
        id = db.Column(db.Integer, primary_key=True)
        user_id = db.Column(db.String(36), db.ForeignKey('users.id'), nullable=False)
        item_id = db.Column(db.Integer, db.ForeignKey('shop_items.id'), nullable=False)
        purchased_at = db.Column(db.DateTime, default=datetime.utcnow)
        
        # Unique constraint to prevent duplicate purchases
        __table_args__ = (db.UniqueConstraint('user_id', 'item_id', name='unique_user_item'),)
    return Purchase

def create_highscore_model(db):
    class Highscore(db.Model):
        __tablename__ = 'highscores'
        
        id = db.Column(db.Integer, primary_key=True)
        user_id = db.Column(db.String(36), db.ForeignKey('users.id'), nullable=False)
        score = db.Column(db.Integer, nullable=False)
        level = db.Column(db.Integer, nullable=False, default=1)
        created_at = db.Column(db.DateTime, default=datetime.utcnow)
        
        # Relationship to user
        user = db.relationship('User', backref='highscores')
    return Highscore

def create_equipped_item_model(db):
    class EquippedItem(db.Model):
        __tablename__ = 'equipped_items'
        
        id = db.Column(db.Integer, primary_key=True)
        user_id = db.Column(db.String(36), db.ForeignKey('users.id'), nullable=False)
        item_id = db.Column(db.Integer, db.ForeignKey('shop_items.id'), nullable=False)
        equipped_at = db.Column(db.DateTime, default=datetime.utcnow)
        
        # Relationships
        user = db.relationship('User', backref='equipped_items')
        item = db.relationship('ShopItem', backref='equipped_by_users')
        
        # Unique constraint: user can only have one item of each type equipped
        __table_args__ = (db.UniqueConstraint('user_id', 'item_id', name='unique_equipped_item'),)
    return EquippedItem

# These will be set by main.py
User = None
ShopItem = None
Purchase = None
Highscore = None
EquippedItem = None