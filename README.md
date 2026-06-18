# Library Management System

A full-stack library management system with:
- React frontend
- Python FastAPI backend
- SQL schema for persistence
- login/logout
- admin panel
- student panel

## Default accounts
- Admin: admin@library.com / Admin123!
- Student: student@library.com / Student123!

## Structure
- backend/ - FastAPI + SQLAlchemy API
- frontend/ - React + Vite UI
- backend/sql/schema.sql - SQL table definitions

## Notes
- The backend uses SQLite by default for local development.
- The logout flow blacklists the JWT so it cannot be reused.
