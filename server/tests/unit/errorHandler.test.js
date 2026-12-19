import { AppError } from '../../src/lib/AppError.js';
import { errorHandler, notFoundHandler } from '../../src/middleware/errorHandler.js';

/** Minimal fake Express response that records what the handler sends. */
function fakeRes() {
  const res = { statusCode: 0, body: undefined };
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (body) => {
    res.body = body;
    return res;
  };
  return res;
}

function handle(err) {
  const res = fakeRes();
  const req = { log: { error: () => {} } };
  errorHandler(err, req, res, () => {});
  return res;
}

describe('errorHandler', () => {
  it('renders an AppError with its status, code, message and details', () => {
    const res = handle(AppError.badRequest('bad', [{ field: 'email' }]));
    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({
      error: { code: 'VALIDATION_ERROR', message: 'bad', details: [{ field: 'email' }] },
    });
  });

  it('always includes details, as null when there are none', () => {
    expect(handle(AppError.notFound()).body.error.details).toBeNull();
  });

  it('hides unknown errors behind a generic 500', () => {
    const res = handle(new Error('db password is hunter2'));
    expect(res.statusCode).toBe(500);
    expect(res.body.error).toEqual({
      code: 'INTERNAL_ERROR',
      message: 'Internal server error',
      details: null,
    });
  });

  it('maps a duplicate-key error (E11000) to 409', () => {
    const res = handle(Object.assign(new Error('E11000'), { code: 11000 }));
    expect(res.statusCode).toBe(409);
    expect(res.body.error.code).toBe('DUPLICATE');
  });

  it('maps an oversized body to 413', () => {
    expect(handle({ type: 'entity.too.large' }).statusCode).toBe(413);
  });

  it('logs AppErrors with a 5xx status', () => {
    const logged = [];
    const req = { log: { error: (...args) => logged.push(args) } };
    errorHandler(new AppError(503, 'X', 'down'), req, fakeRes(), () => {});
    expect(logged).toHaveLength(1);
  });
});

describe('notFoundHandler', () => {
  it('forwards a ROUTE_NOT_FOUND AppError', () => {
    let forwarded;
    notFoundHandler({ method: 'GET', path: '/nope' }, {}, (err) => {
      forwarded = err;
    });
    expect(forwarded).toBeInstanceOf(AppError);
    expect(forwarded).toMatchObject({ status: 404, code: 'ROUTE_NOT_FOUND' });
  });
});
