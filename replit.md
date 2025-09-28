# Overview

Money Rush Pig Game is a browser-based 2D arcade game built with Flask and HTML5 Canvas. Players control a pig character that moves around the screen collecting coins while avoiding obstacles. The game features a dark theme interface with Bootstrap styling and implements real-time gameplay mechanics including collision detection, scoring, and game over states.

# User Preferences

Preferred communication style: Simple, everyday language.

# System Architecture

## Frontend Architecture
- **HTML5 Canvas Rendering**: Game graphics are rendered using the Canvas API for smooth 2D gameplay
- **Bootstrap Dark Theme**: UI components use Bootstrap with a dark theme for consistent styling
- **Responsive Design**: Game canvas scales appropriately for different screen sizes
- **Event-Driven Input**: Keyboard controls (arrow keys) for player movement with touch control support planned

## Backend Architecture
- **Flask Web Framework**: Lightweight Python web server serving static assets and templates
- **Template Engine**: Jinja2 templating for HTML generation
- **Static Asset Serving**: CSS, JavaScript, and image assets served through Flask's static file handling
- **Development Configuration**: Debug mode enabled with logging for development purposes

## Game Engine Design
- **Object-Oriented Game Structure**: Game class encapsulates all game state and logic
- **Entity System**: Separate objects for pig (player), coins (collectibles), and obstacles (enemies)
- **Game Loop Pattern**: Continuous update/render cycle for real-time gameplay
- **Collision Detection**: Boundary checking for game object interactions
- **Audio System**: Web Audio API integration for game sound effects

## State Management
- **Client-Side Game State**: All game logic runs in the browser JavaScript
- **Score Tracking**: Real-time score updates displayed in the UI
- **Game Over Handling**: State transitions between active gameplay and game over screens

# External Dependencies

## Frontend Libraries
- **Bootstrap CSS**: Dark theme styling framework via CDN
- **Web Audio API**: Browser-native audio for game sound effects

## Backend Dependencies
- **Flask**: Python web framework for serving the application
- **Python Logging**: Built-in logging module for development debugging

## Asset Requirements
- **SVG Graphics**: Vector images for pig, coin, and obstacle sprites
- **Static File Structure**: Organized CSS, JavaScript, and asset directories