export const openapiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'Video Processing Backend',
    version: '0.1.0',
  },
  paths: {
    '/health': {
      get: {
        summary: 'Health check',
        responses: {
          '200': {
            description: 'OK',
          },
        },
      },
    },
    '/api/v1/uploads/initiate': {
      post: {
        summary: 'Initiate a video upload and create a processing job',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['filename', 'contentType'],
                properties: {
                  userId: { type: 'string', format: 'uuid' },
                  filename: { type: 'string' },
                  contentType: { type: 'string' },
                },
              },
            },
          },
        },
        responses: {
          '201': {
            description: 'Created',
          },
          '400': {
            description: 'Validation error',
          },
        },
      },
    },
    '/api/v1/jobs/{id}': {
      get: {
        summary: 'Retrieve job status',
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', format: 'uuid' },
          },
        ],
        responses: {
          '200': { description: 'OK' },
          '404': { description: 'Not found' },
        },
      },
    },
    '/api/v1/hooks/processing-callback': {
      post: {
        summary: 'Callback hook to update job status (placeholder)',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['jobId', 'status'],
                properties: {
                  jobId: { type: 'string', format: 'uuid' },
                  status: {
                    type: 'string',
                    enum: ['PROCESSING', 'COMPLETED', 'FAILED'],
                  },
                  outputUri: { type: 'string' },
                  errorMessage: { type: 'string' },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'OK' },
          '400': { description: 'Validation error' },
          '404': { description: 'Not found' },
        },
      },
    },
  },
} as const;
