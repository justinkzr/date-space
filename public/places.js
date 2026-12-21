// Places you can tag an album with, for the travel globe: [name, lat, lng].
// Kept offline on purpose, so trip names never get sent to a map service.
window.PLACES = [
  // Singapore
  ['Singapore', 1.29, 103.85], ['Sentosa, Singapore', 1.25, 103.83], ['Marina Bay, Singapore', 1.28, 103.86], ['Orchard, Singapore', 1.30, 103.83],
  ['Changi, Singapore', 1.36, 103.99], ['Jurong, Singapore', 1.33, 103.74], ['Punggol, Singapore', 1.40, 103.91], ['Pulau Ubin, Singapore', 1.41, 103.96],
  // Malaysia, Indonesia, Brunei
  ['Johor Bahru, Malaysia', 1.49, 103.74], ['Kuala Lumpur, Malaysia', 3.14, 101.69], ['Malacca, Malaysia', 2.19, 102.25], ['Penang, Malaysia', 5.41, 100.33],
  ['Ipoh, Malaysia', 4.60, 101.08], ['Langkawi, Malaysia', 6.35, 99.80], ['Cameron Highlands, Malaysia', 4.47, 101.38], ['Genting Highlands, Malaysia', 3.42, 101.79],
  ['Desaru, Malaysia', 1.55, 104.26], ['Tioman, Malaysia', 2.79, 104.17], ['Kota Kinabalu, Malaysia', 5.98, 116.07], ['Kuching, Malaysia', 1.55, 110.35],
  ['Bali, Indonesia', -8.41, 115.19], ['Jakarta, Indonesia', -6.21, 106.85], ['Batam, Indonesia', 1.05, 104.03], ['Bintan, Indonesia', 1.08, 104.48],
  ['Yogyakarta, Indonesia', -7.80, 110.37], ['Lombok, Indonesia', -8.65, 116.32], ['Komodo, Indonesia', -8.55, 119.49], ['Bandung, Indonesia', -6.92, 107.61],
  ['Brunei', 4.90, 114.94],
  // Thailand, Vietnam, Cambodia, Laos, Myanmar, Philippines
  ['Bangkok, Thailand', 13.76, 100.50], ['Phuket, Thailand', 7.88, 98.39], ['Chiang Mai, Thailand', 18.79, 98.98], ['Krabi, Thailand', 8.09, 98.91],
  ['Koh Samui, Thailand', 9.51, 100.01], ['Pattaya, Thailand', 12.93, 100.88], ['Hua Hin, Thailand', 12.57, 99.96],
  ['Hanoi, Vietnam', 21.03, 105.85], ['Ho Chi Minh City, Vietnam', 10.82, 106.63], ['Da Nang, Vietnam', 16.05, 108.21], ['Hoi An, Vietnam', 15.88, 108.33],
  ['Nha Trang, Vietnam', 12.24, 109.19], ['Ha Long Bay, Vietnam', 20.91, 107.18], ['Phu Quoc, Vietnam', 10.29, 103.98], ['Sapa, Vietnam', 22.34, 103.84],
  ['Siem Reap, Cambodia', 13.36, 103.86], ['Phnom Penh, Cambodia', 11.56, 104.92], ['Luang Prabang, Laos', 19.89, 102.13], ['Yangon, Myanmar', 16.84, 96.17],
  ['Manila, Philippines', 14.60, 120.98], ['Cebu, Philippines', 10.32, 123.89], ['Boracay, Philippines', 11.97, 121.92], ['Palawan, Philippines', 9.84, 118.74],
  // East Asia
  ['Tokyo, Japan', 35.68, 139.69], ['Osaka, Japan', 34.69, 135.50], ['Kyoto, Japan', 35.01, 135.77], ['Nara, Japan', 34.69, 135.80],
  ['Hokkaido, Japan', 43.06, 141.35], ['Fukuoka, Japan', 33.59, 130.40], ['Okinawa, Japan', 26.21, 127.68], ['Nagoya, Japan', 35.18, 136.91],
  ['Hiroshima, Japan', 34.39, 132.46], ['Mount Fuji, Japan', 35.36, 138.73], ['Hakone, Japan', 35.23, 139.11],
  ['Seoul, South Korea', 37.57, 126.98], ['Busan, South Korea', 35.18, 129.08], ['Jeju, South Korea', 33.50, 126.53],
  ['Taipei, Taiwan', 25.03, 121.57], ['Taichung, Taiwan', 24.15, 120.67], ['Tainan, Taiwan', 22.99, 120.21], ['Kaohsiung, Taiwan', 22.63, 120.30],
  ['Hong Kong', 22.32, 114.17], ['Macau', 22.20, 113.54], ['Beijing, China', 39.90, 116.40], ['Shanghai, China', 31.23, 121.47],
  ['Guangzhou, China', 23.13, 113.26], ['Shenzhen, China', 22.54, 114.06], ['Chengdu, China', 30.57, 104.07], ["Xi'an, China", 34.34, 108.94],
  ['Hangzhou, China', 30.27, 120.16], ['Xiamen, China', 24.48, 118.09], ['Guilin, China', 25.27, 110.29], ['Harbin, China', 45.80, 126.53],
  ['Ulaanbaatar, Mongolia', 47.89, 106.91],
  // South Asia & Middle East
  ['Maldives', 4.18, 73.51], ['Sri Lanka', 6.93, 79.86], ['Kathmandu, Nepal', 27.72, 85.32], ['Bhutan', 27.47, 89.64],
  ['Delhi, India', 28.61, 77.21], ['Mumbai, India', 19.08, 72.88], ['Goa, India', 15.30, 74.12], ['Jaipur, India', 26.91, 75.79], ['Agra, India', 27.18, 78.01],
  ['Dubai, UAE', 25.20, 55.27], ['Abu Dhabi, UAE', 24.45, 54.38], ['Doha, Qatar', 25.29, 51.53], ['Istanbul, Türkiye', 41.01, 28.98],
  ['Cappadocia, Türkiye', 38.64, 34.83], ['Jordan (Petra)', 30.33, 35.44], ['Cairo, Egypt', 30.04, 31.24],
  // Australia & NZ & Pacific
  ['Sydney, Australia', -33.87, 151.21], ['Melbourne, Australia', -37.81, 144.96], ['Perth, Australia', -31.95, 115.86], ['Brisbane, Australia', -27.47, 153.03],
  ['Gold Coast, Australia', -28.02, 153.40], ['Cairns, Australia', -16.92, 145.77], ['Adelaide, Australia', -34.93, 138.60], ['Tasmania, Australia', -42.88, 147.33],
  ['Auckland, New Zealand', -36.85, 174.76], ['Queenstown, New Zealand', -45.03, 168.66], ['Christchurch, New Zealand', -43.53, 172.64], ['Wellington, New Zealand', -41.29, 174.78],
  ['Fiji', -17.71, 178.07], ['Hawaii, USA', 21.31, -157.86], ['Bora Bora', -16.50, -151.74],
  // Europe
  ['London, UK', 51.51, -0.13], ['Edinburgh, UK', 55.95, -3.19], ['Manchester, UK', 53.48, -2.24], ['Dublin, Ireland', 53.35, -6.26],
  ['Paris, France', 48.86, 2.35], ['Nice, France', 43.70, 7.27], ['Lyon, France', 45.76, 4.84], ['Amsterdam, Netherlands', 52.37, 4.90],
  ['Brussels, Belgium', 50.85, 4.35], ['Bruges, Belgium', 51.21, 3.22], ['Berlin, Germany', 52.52, 13.40], ['Munich, Germany', 48.14, 11.58],
  ['Frankfurt, Germany', 50.11, 8.68], ['Vienna, Austria', 48.21, 16.37], ['Salzburg, Austria', 47.81, 13.06], ['Hallstatt, Austria', 47.56, 13.65],
  ['Zurich, Switzerland', 47.38, 8.54], ['Interlaken, Switzerland', 46.69, 7.86], ['Lucerne, Switzerland', 47.05, 8.31], ['Geneva, Switzerland', 46.20, 6.14],
  ['Zermatt, Switzerland', 46.02, 7.75], ['Rome, Italy', 41.90, 12.50], ['Venice, Italy', 45.44, 12.32], ['Florence, Italy', 43.77, 11.26],
  ['Milan, Italy', 45.46, 9.19], ['Amalfi Coast, Italy', 40.63, 14.60], ['Cinque Terre, Italy', 44.13, 9.71], ['Lake Como, Italy', 45.99, 9.26],
  ['Barcelona, Spain', 41.39, 2.17], ['Madrid, Spain', 40.42, -3.70], ['Seville, Spain', 37.39, -5.98], ['Mallorca, Spain', 39.70, 2.99],
  ['Lisbon, Portugal', 38.72, -9.14], ['Porto, Portugal', 41.15, -8.61], ['Prague, Czechia', 50.08, 14.44], ['Budapest, Hungary', 47.50, 19.04],
  ['Kraków, Poland', 50.06, 19.94], ['Warsaw, Poland', 52.23, 21.01], ['Copenhagen, Denmark', 55.68, 12.57], ['Stockholm, Sweden', 59.33, 18.07],
  ['Oslo, Norway', 59.91, 10.75], ['Bergen, Norway', 60.39, 5.32], ['Tromsø, Norway', 69.65, 18.96], ['Lofoten, Norway', 68.21, 13.95],
  ['Helsinki, Finland', 60.17, 24.94], ['Rovaniemi, Finland', 66.50, 25.73], ['Reykjavík, Iceland', 64.15, -21.94], ['Tallinn, Estonia', 59.44, 24.75],
  ['Athens, Greece', 37.98, 23.73], ['Santorini, Greece', 36.39, 25.46], ['Mykonos, Greece', 37.45, 25.33], ['Dubrovnik, Croatia', 42.65, 18.09],
  ['Split, Croatia', 43.51, 16.44], ['Ljubljana, Slovenia', 46.06, 14.51], ['Lake Bled, Slovenia', 46.37, 14.11], ['Monaco', 43.74, 7.42],
  // Americas
  ['New York, USA', 40.71, -74.01], ['Los Angeles, USA', 34.05, -118.24], ['San Francisco, USA', 37.77, -122.42], ['Las Vegas, USA', 36.17, -115.14],
  ['Seattle, USA', 47.61, -122.33], ['Chicago, USA', 41.88, -87.63], ['Boston, USA', 42.36, -71.06], ['Washington DC, USA', 38.91, -77.04],
  ['Miami, USA', 25.76, -80.19], ['Orlando, USA', 28.54, -81.38], ['Grand Canyon, USA', 36.11, -112.11], ['Yosemite, USA', 37.87, -119.54],
  ['Vancouver, Canada', 49.28, -123.12], ['Toronto, Canada', 43.65, -79.38], ['Banff, Canada', 51.18, -115.57], ['Montreal, Canada', 45.50, -73.57],
  ['Mexico City, Mexico', 19.43, -99.13], ['Cancún, Mexico', 21.16, -86.85], ['Havana, Cuba', 23.11, -82.37], ['Lima, Peru', -12.05, -77.04],
  ['Machu Picchu, Peru', -13.16, -72.55], ['Rio de Janeiro, Brazil', -22.91, -43.17], ['Buenos Aires, Argentina', -34.60, -58.38], ['Patagonia, Argentina', -50.34, -72.26],
  ['Santiago, Chile', -33.45, -70.67],
  // Africa
  ['Cape Town, South Africa', -33.92, 18.42], ['Marrakesh, Morocco', 31.63, -7.99], ['Zanzibar, Tanzania', -6.17, 39.20], ['Serengeti, Tanzania', -2.33, 34.83],
  ['Nairobi, Kenya', -1.29, 36.82], ['Mauritius', -20.16, 57.50], ['Seychelles', -4.62, 55.45],
];
