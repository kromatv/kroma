declare module 'react-native/Libraries/Core/ExceptionsManager' {
  export interface ExceptionData {
    message: string;
    originalMessage: string | null;
    name: string | null;
    componentStack: string | null;
    extraData?: { rawStack?: string };
  }

  const ExceptionsManager: {
    unstable_setExceptionDecorator(decorate: (data: ExceptionData) => ExceptionData): void;
  };
  export default ExceptionsManager;
}
