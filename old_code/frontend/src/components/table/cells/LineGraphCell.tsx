// import React from 'react';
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

// ChartJS.register(
//   LineElement,
//   CategoryScale,
//   LinearScale,
//   PointElement,
//   Tooltip
// );

// /*
// please remove the starting and ending vertical lines (including the y axis line) and completely remove the horizontal lines (include the x axis line). Also, there is too much room at the top (even though the price ends at $2000, the graph goes for another $200, compressing the entire line to only half of the graph)

// so at the end, there should only be the vertical lines for the times in the middle. also, the dots should be solid

// the graph should look like this

// $32                        |                       |
//                                |                       |
// $23                        |                       |
//                                |                       |
// $14                        |                       |

//      4/04/24         7/08/24            9/23/24           10/03/24
// */

// const LineGraphCell: React.FC<ColumnDataMap['graph']> = ({
//   timePricePairs,
// }) => {
//   if (timePricePairs.length < 2) {
//     return <>Not enough data.</>;
//   }

//   const data = {
//     labels: timePricePairs.map((pair) =>
//       new Date(pair.time)
//         .toLocaleDateString('en-US', {
//           month: 'numeric',
//           day: 'numeric',
//           year: '2-digit',
//         })
//         .replace('/20', '/')
//     ),
//     datasets: [
//       {
//         data: timePricePairs.map((pair) => pair.price),
//         fill: false,
//         borderColor: 'rgba(75, 192, 192, 1)',
//         tension: 0.1,
//       },
//     ],
//   };

//   const options = {
//     plugins: {
//       legend: {
//         display: false,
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
//           maxTicksLimit: timePricePairs.length,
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
//           maxTicksLimit: 3,
//         },
//       },
//     },
//     elements: {
//       line: {
//         borderWidth: 2,
//       },
//       point: {
//         radius: 4,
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
//       <Line data={data} options={options} />
//     </div>
//   );
// };

// export default LineGraphCell;
