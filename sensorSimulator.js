const axios = require("axios");

const API_URL = "http://localhost:5000/sensors/add";

function generateSensorData() {

    const temperature = (Math.random() * 10 + 2).toFixed(2); 
    const humidity = (Math.random() * 40 + 40).toFixed(2);

    const data = {
        location: "Cold Storage",
        temperature: temperature,
        humidity: humidity
    };

    axios.post(API_URL, data)
        .then(res => {
            console.log("Sensor data sent:", data);
        })
        .catch(err => {
            console.error("Error sending data");
        });

}

setInterval(generateSensorData, 5000);
