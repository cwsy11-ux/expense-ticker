import webhookHandler from '../../api/webhook/transaction';

export default async function netlifyTransactionHandler(
  req: Request
): Promise<Response> {
  const body = req.method === 'POST' ? await req.text() : '';
  let statusCode = 200;
  const headers: Record<string, string> = {};
  let responseBody = '';

  const headerMap: Record<string, string> = {};
  req.headers.forEach((value, key) => {
    headerMap[key] = value;
  });

  await webhookHandler(
    {
      method: req.method,
      body,
      headers: headerMap,
    },
    {
      get statusCode() {
        return statusCode;
      },
      set statusCode(code: number) {
        statusCode = code;
      },
      setHeader(name: string, value: string) {
        headers[name] = value;
      },
      end(chunk?: string) {
        if (chunk) responseBody += chunk;
      },
    }
  );

  return new Response(responseBody, {
    status: statusCode,
    headers,
  });
}
