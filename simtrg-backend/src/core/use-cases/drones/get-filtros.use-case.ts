import { Injectable } from '@nestjs/common'
import { IFotoDronRepository } from '../../domain/repositories/foto-dron.repository'
import { FotoDronDomain } from '../../domain/entities/foto-dron.entity'

@Injectable()
export class GetFiltrosUseCase {
  constructor(private fotoDronRepository: IFotoDronRepository) {}

  async execute() {
    const fotos = await this.fotoDronRepository.findAll()

    const provincias = this.extraerProvincias(fotos)
    const fechas = this.extraerFechas(fotos)
    const operadores = this.extraerOperadores(fotos)

    return { provincias, fechas, operadores }
  }

  private extraerProvincias(fotos: FotoDronDomain[]): string[] {
    const provinciasCandidatas = new Set<string>()

    fotos.forEach(foto => {
      if (foto.provincia) provinciasCandidatas.add(foto.provincia)
    })

    return Array.from(provinciasCandidatas).sort((a, b) => a.localeCompare(b))
  }

  private extraerFechas(fotos: FotoDronDomain[]): string[] {
    const fechasSet = new Set<string>()
    fotos.forEach(foto => {
      const fecha = new Date(foto.fechaCaptura || foto.createdAt).toLocaleDateString('es-EC')
      fechasSet.add(fecha)
    })
    return Array.from(fechasSet).sort((a, b) => b.localeCompare(a))
  }

  private extraerOperadores(fotos: FotoDronDomain[]): string[] {
    const operadoresSet = new Set<string>()
    fotos.forEach(foto => {
      if (foto.operadorId) operadoresSet.add(foto.operadorId)
    })
    return Array.from(operadoresSet).sort((a, b) => a.localeCompare(b))
  }
}
