module.exports = {
    apps: [{
        name: "archemapi",
        script: "./archemapi.js",
        env: {
            NODE_ENV: "prod"
        },
        env_production: {
            NODE_ENV: "prod",
        }
    }]
}