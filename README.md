# PawFinder 🐾

**PawFinder** is a web application that helps people report lost and found pets and share pets available for adoption.

## 🌐 Live Demo

**Website:** https://pawfinder-kohl.vercel.app/

## ✨ Features

- User registration and login
- Submit lost-pet and found-pet reports
- Browse pet reports
- Upload pet images
- Create adoption listings
- Apply to adopt pets and manage applications

## 🛠️ Tech Stack

- **Frontend:** React, Vite, JavaScript, HTML, CSS
- **Backend:** Node.js, Express.js, REST API
- **Database:** MongoDB with Mongoose
- **Authentication:** JWT and bcrypt
- **Image Uploads:** ImageKit
- **Deployment:** Vercel (frontend), Render (backend)

## 🏗️ Architecture

The React frontend communicates with the Node.js/Express REST API. The backend handles authentication, pet reports and adoption-related requests, stores application data in MongoDB, and uses ImageKit for image uploads.

## 🚀 Visit the Project

Open the live application:

https://pawfinder-kohl.vercel.app/

## 👨‍💻 Development

To run the frontend locally, clone the repository and install its dependencies:

```bash
git clone https://github.com/adityaanil03/pawfinder.git
cd pawfinder
npm install
npm run dev
```

Backend setup is located in the `server` directory. Configure the required environment variables before starting the server.

---

Made with ❤️ to help pets find their way home.
