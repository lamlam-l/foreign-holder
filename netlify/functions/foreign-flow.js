const API_ROOT = "https://api2.simplize.vn/api/historical/quote/prices/";

exports.handler = async (event) => {
  try {
    const ticker = (event.queryStringParameters && event.queryStringParameters.ticker || "").trim();
    const page = (event.queryStringParameters && event.queryStringParameters.page) || "0";
    const size = (event.queryStringParameters && event.queryStringParameters.size) || "100";

    if (!ticker) {
      return {
        statusCode: 400,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Access-Control-Allow-Origin": "*",
        },
        body: JSON.stringify({ status: 400, message: "Cần có mã cổ phiếu", data: [] }),
      };
    }

    const upstream = new URL(`${API_ROOT}${encodeURIComponent(ticker.toUpperCase())}`);
    upstream.searchParams.set("page", page);
    upstream.searchParams.set("size", size);

    const response = await fetch(upstream);
    const body = await response.text();

    return {
      statusCode: response.status,
      headers: {
        "Content-Type": response.headers.get("content-type") || "application/json; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-cache",
      },
      body,
    };
  } catch (error) {
    return {
      statusCode: 502,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
      },
      body: JSON.stringify({ status: 502, message: error.message, data: [] }),
    };
  }
};
