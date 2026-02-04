// import React, { useEffect, useState } from 'react';
// import { Line } from 'react-chartjs-2';
// import {
//   Chart as ChartJS,
//   LineElement,
//   CategoryScale,
//   LinearScale,
//   PointElement,
//   Tooltip,
// } from 'chart.js';
// import { ColumnDataMap } from '../types';
// import LineGraphCell from './LineGraphCell';

// ChartJS.register(
//   LineElement,
//   CategoryScale,
//   LinearScale,
//   PointElement,
//   Tooltip
// );

// // Function to calculate a rolling average
// const calculateRollingAverage = (data: number[], windowSize: number) => {
//   let rollingAverages: number[] = [];
//   for (let i = 0; i < data.length; i++) {
//     const start = Math.max(0, i - windowSize + 1);
//     const subset = data.slice(start, i + 1);
//     const avg = subset.reduce((acc, val) => acc + val, 0) / subset.length;
//     rollingAverages.push(avg);
//   }
//   return rollingAverages;
// };

// // Function to generate random price data around a base price
// const generateRandomPriceData = (
//   basePrice: number,
//   length: number,
//   fluctuation: number
// ) => {
//   let prices = [];
//   for (let i = 0; i < length; i++) {
//     // Generate prices with fluctuation around the base price
//     let randomPrice =
//       basePrice + (Math.random() * fluctuation - fluctuation / 2);
//     prices.push(randomPrice.toFixed(2)); // Keep 2 decimal places
//   }
//   return prices.map(Number);
// };

// // Function to generate random dates every 2 weeks
// const generateRandomDates = (length: number) => {
//   let dates = [];
//   let currentDate = new Date();
//   for (let i = 0; i < length; i++) {
//     currentDate.setDate(currentDate.getDate() - 14); // Subtract 14 days (2 weeks)
//     dates.push(
//       currentDate.toLocaleDateString('en-US', {
//         month: 'numeric',
//         day: 'numeric',
//         year: '2-digit',
//       })
//     );
//   }
//   return dates.reverse(); // Reverse to get ascending order
// };

// const CommodityGraphCell: React.FC<{
//   defaultCommodity?: string;
//   timePricePairs?: {
//     time: string;
//     price: number;
//   }[];
// }> = ({ defaultCommodity, timePricePairs }) => {
//   if (timePricePairs) {
//     return <LineGraphCell timePricePairs={timePricePairs} />;
//   }

//   const commodities = [
//     { name: 'Lumber', basePrice: 494, fluctuation: 50 },
//     { name: 'Oil', basePrice: 71.05, fluctuation: 10 },
//     { name: 'Aluminum', basePrice: 2272.75, fluctuation: 100 },
//   ];

//   // Randomly select the commodity
//   const [commodity, setCommodity] = useState({
//     name: '',
//     basePrice: 0,
//     fluctuation: 0,
//   });

//   useEffect(() => {
//     let commodity;
//     if (defaultCommodity) {
//       commodity = commodities.find((c) => c.name === defaultCommodity);
//     } else {
//       commodity = commodities[Math.floor(Math.random() * commodities.length)];
//     }
//     setCommodity(commodity);
//   }, []); // Run once when the component mounts

//   // Generate random prices and dates
//   const prices = generateRandomPriceData(
//     commodity.basePrice,
//     15,
//     commodity.fluctuation
//   ); // Generate 15 data points (15 * 2 weeks = 30 weeks)
//   const rollingAveragePrices = calculateRollingAverage(prices, 3); // 3-point rolling average for smoother data
//   const dates = generateRandomDates(15); // Generate 15 two-week periods

//   const data = {
//     labels: dates,
//     datasets: [
//       {
//         label: `${commodity.name} Prices`,
//         data: prices,
//         fill: false,
//         borderColor: 'rgba(75, 192, 192, 1)',
//         tension: 0.1,
//       },
//       {
//         label: '3-period Rolling Average',
//         data: rollingAveragePrices,
//         fill: false,
//         borderColor: 'rgba(192, 75, 75, 1)',
//         tension: 0.1,
//       },
//     ],
//   };

//   const options = {
//     plugins: {
//       legend: {
//         display: true,
//       },
//     },
//     scales: {
//       x: {
//         display: true,
//         grid: {
//           display: false,
//           drawBorder: false,
//           drawOnChartArea: false,
//           drawTicks: true,
//         },
//         ticks: {
//           maxTicksLimit: dates.length,
//         },
//       },
//       y: {
//         display: true,
//         grid: {
//           display: false,
//           drawBorder: false,
//           drawOnChartArea: false,
//           drawTicks: true,
//         },
//         ticks: {
//           callback: function (value: number) {
//             return `$${value}`;
//           },
//           maxTicksLimit: 5,
//         },
//       },
//     },
//     elements: {
//       line: {
//         borderWidth: 2,
//       },
//       point: {
//         radius: 3,
//       },
//     },
//     layout: {
//       padding: {
//         top: 0,
//         bottom: 10,
//       },
//     },
//   };

//   return (
//     <div>
//       <h2>{commodity.name} Prices (with Rolling Average)</h2>
//       <Line data={data} options={options} />
//     </div>
//   );
// };

// export default CommodityGraphCell;
